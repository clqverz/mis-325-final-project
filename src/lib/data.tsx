import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { creditWindow } from './creditWindow'
import { today as getToday } from './dates'
import { busyMinutes, isActive, remainingNeed, sessionsFor, weakAreas } from './progress'
import { buildSchedule, type DraftTask } from './schedule'
import { store } from './store'
import { isCore, type ExamAttempt, type PlanTask, type Profile, type Reference, type Section, type SectionPlan, type StudySession, type WeeklyTip } from './types'

interface Tables {
  profile: Profile | null
  plans: SectionPlan[]
  tasks: PlanTask[]
  sessions: StudySession[]
  attempts: ExamAttempt[]
  tips: WeeklyTip[]
}
export interface PlanRequest { section: Section; exam_date: string; total_hours: number; is_retake: boolean }

async function loadTables(): Promise<Tables> {
  const [profiles, plans, tasks, sessions, attempts, tips] = await Promise.all([
    store.list<Profile>('profiles'),
    store.list<SectionPlan>('section_plans'),
    store.list<PlanTask>('plan_tasks'),
    store.list<StudySession>('study_sessions'),
    store.list<ExamAttempt>('exam_attempts'),
    store.list<WeeklyTip>('weekly_tips'),
  ])
  return { profile: profiles[0] ?? null, plans, tasks, sessions, attempts, tips }
}

function useDataValue() {
  const [ref, setRef] = useState<Reference | null>(null)
  const [t, setT] = useState<Tables | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [today, setToday] = useState(getToday)

  const refresh = useCallback(async () => {
    const tables = await loadTables()
    setT(tables)
  }, [])

  const load = useCallback(async () => {
    setError(null)
    try {
      const [r] = await Promise.all([store.reference(), refresh()])
      setRef(r)
    } catch (e) {
      console.error(e)
      setError('Your data could not be loaded. Check your connection and try again.')
    }
  }, [refresh])

  useEffect(() => {
    void load()
    // An installed app can stay open overnight, so check the date whenever it's shown again.
    const onShow = () => setToday(getToday())
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const ready = useMemo(() => {
    if (!ref || !t) return null
    const areas = (s: Section) => ref.blueprint_areas.filter((a) => a.section === s).sort((a, b) => a.sort - b.sort)
    const weak = weakAreas(t.sessions)
    const weakSet = new Set(weak.map((w) => w.area_id))
    const active = t.plans.filter((p) => isActive(p, t.attempts, today)).sort((a, b) => a.exam_date.localeCompare(b.exam_date))
    const window = creditWindow(t.attempts, t.profile?.window_months ?? 30, today)
    const sections: Section[] = ['AUD', 'FAR', 'REG', t.profile?.discipline ?? 'BAR']
    // A Discipline already passed fills the fourth slot even if the profile now names another.
    const passedDiscipline = window.valid.find((a) => !isCore(a.section))
    if (passedDiscipline) sections[3] = passedDiscipline.section
    return {
      areas, weak, weakSet, active, window, sections,
      areaName: (id: string) => ref.blueprint_areas.find((a) => a.id === id)?.name ?? id,
    }
  }, [ref, t, today])

  if (!ref || !t || !ready) return { status: error ? ('error' as const) : ('loading' as const), error, load }

  /** Works out what a plan would look like without saving it. */
  const draft = (req: PlanRequest, existing: SectionPlan | null, hours = t.profile?.hours ?? []) => {
    const areas = ready.areas(req.section)
    const logged = existing ? sessionsFor(existing, t.sessions) : []
    const need = remainingNeed(req, areas, logged, ready.weakSet)
    const busy = busyMinutes(req.section, ready.active, t.tasks, t.sessions, today)
    return { need, busy, ...buildSchedule({ areas, need, weak: ready.weakSet, from: today, examDate: req.exam_date, hours, busy }) }
  }

  /** Swaps a plan's unfinished tasks for new ones. New tasks go in first, so a failure never leaves an empty plan. */
  const replaceTasks = async (planId: string, next: DraftTask[], removeDone: boolean) => {
    const old = t.tasks.filter((x) => x.plan_id === planId && (removeDone || !x.done)).map((x) => x.id)
    const added = await store.insert<PlanTask>('plan_tasks', next.map((x) => ({ ...x, plan_id: planId })))
    try {
      await store.remove('plan_tasks', old)
    } catch (e) {
      await store.remove('plan_tasks', added.map((x) => x.id)).catch(() => {})
      throw e
    }
  }

  return {
    status: 'ready' as const,
    ...t,
    ...ready,
    ref,
    today,
    refresh,
    draft,

    saveProfile: async (p: Omit<Profile, 'id'>) => {
      if (t.profile) await store.update<Profile>('profiles', t.profile.id, p)
      else await store.insert<Profile>('profiles', [p])
      await refresh()
    },

    /** Creates a plan, or changes the current one while keeping finished work. */
    savePlan: async (req: PlanRequest, hours?: number[]) => {
      const row = t.plans.find((p) => p.section === req.section) ?? null
      const current = row && isActive(row, t.attempts, today) ? row : null
      const { tasks } = draft(req, current, hours)
      const fields = { ...req, baseline_date: today, start_date: current?.start_date ?? today }
      let id = row?.id
      if (id) await store.update<SectionPlan>('section_plans', id, fields)
      else id = (await store.insert<SectionPlan>('section_plans', [fields]))[0].id
      await replaceTasks(id, tasks, !current)
      await refresh()
    },

    deletePlan: async (id: string) => {
      await store.remove('section_plans', [id])
      await refresh()
    },

    saveSession: async (s: Omit<StudySession, 'id'>, id?: string) => {
      if (id) await store.update<StudySession>('study_sessions', id, s)
      else await store.insert<StudySession>('study_sessions', [s])
      if (s.task_id) await store.update<PlanTask>('plan_tasks', s.task_id, { done: true })
      await refresh()
    },

    deleteSession: async (s: StudySession) => {
      await store.remove('study_sessions', [s.id])
      const others = t.sessions.some((x) => x.id !== s.id && x.task_id === s.task_id)
      if (s.task_id && !others) await store.update<PlanTask>('plan_tasks', s.task_id, { done: false })
      await refresh()
    },

    saveAttempt: async (a: Omit<ExamAttempt, 'id'>, id?: string) => {
      if (id) await store.update<ExamAttempt>('exam_attempts', id, a)
      else await store.insert<ExamAttempt>('exam_attempts', [a])
      await refresh()
    },

    deleteAttempt: async (id: string) => {
      await store.remove('exam_attempts', [id])
      await refresh()
    },
  }
}

type DataValue = ReturnType<typeof useDataValue>
export type Data = Extract<DataValue, { status: 'ready' }>
const Ctx = createContext<DataValue | null>(null)

export const DataProvider = ({ children }: { children: ReactNode }) => <Ctx.Provider value={useDataValue()}>{children}</Ctx.Provider>
export const useDataStatus = () => useContext(Ctx)!
/** Only use below the loading gate in App. */
export function useData(): Data {
  const d = useContext(Ctx)
  if (d?.status !== 'ready') throw new Error('Data is not loaded')
  return d
}
