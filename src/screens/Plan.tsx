import { useState } from 'react'
import { PlanAlert } from '../components/PlanAlert'
import { PlanForm, type PlanDraft } from '../components/PlanForm'
import { SessionForm, type SessionDraft } from '../components/SessionForm'
import { TaskRow } from '../components/TaskRow'
import { Bar, Notice, useSave } from '../components/ui'
import { useData } from '../lib/data'
import { addDays, addMonths, fmtDate, fmtDay, fmtMinutes, fmtShort, weekday, weekStart } from '../lib/dates'
import { sessionsFor } from '../lib/progress'
import { areaTargets, BLOCK } from '../lib/schedule'
import type { PlanTask, SectionPlan } from '../lib/types'

const total = (xs: PlanTask[]) => xs.reduce((a, t) => a + t.planned_minutes, 0)

export function Plan() {
  const d = useData()
  const [chosen, setChosen] = useState<string | null>(null)
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [plan, setPlan] = useState<PlanDraft | null>(null)
  const [log, setLog] = useState<SessionDraft | null>(null)
  const del = useSave()

  const current = d.active.find((p) => p.id === chosen) ?? d.active[0]
  const unplanned = d.sections.filter((s) => !d.active.some((p) => p.section === s) && !d.window.valid.some((a) => a.section === s))

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Study plan</h1>
        {unplanned.length > 0 && <button className="btn-quiet" onClick={() => setPlan({})}>Add a section</button>}
      </header>

      {d.active.length > 1 && (
        <div className="mb-4 flex gap-2" role="group" aria-label="Section">
          {d.active.map((p) => (
            <button key={p.id} aria-pressed={p === current} className={`btn ${p === current ? 'bg-ink text-white' : 'bg-white'}`} onClick={() => setChosen(p.id)}>{p.section}</button>
          ))}
        </div>
      )}

      {!current ? (
        <section className="card">
          <p className="mb-3">You don't have an active plan. Choose a section and exam date, and PassPlan will lay out the weeks between.</p>
          {unplanned.length > 0 && <button className="btn-primary" onClick={() => setPlan({})}>Create a study plan</button>}
        </section>
      ) : (
        <div className="space-y-4">
          <section className="card">
            <h2 className="text-lg">{current.section} on {fmtDate(current.exam_date)}</h2>
            <p className="text-soft">{current.total_hours} hours in total{current.is_retake && ', focused on your weak areas'}</p>
            <Topics plan={current} />
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-quiet" onClick={() => setPlan({ section: current.section })}>Change date or hours</button>
              <button className="btn-quiet" onClick={() => setPlan({ section: current.section, rebalance: true })}>Rebalance</button>
              <button className="btn-danger" disabled={del.busy}
                onClick={() => { if (confirm(`Delete your ${current.section} plan? Logged study sessions are kept.`)) void del.run(() => d.deletePlan(current.id)) }}>Delete plan</button>
            </div>
            {del.error && <p className="mt-2 text-sm text-red">{del.error}</p>}
          </section>
          <PlanAlert plan={current} onFix={() => setPlan({ section: current.section, rebalance: true })} />
          <div className="flex gap-2" role="group" aria-label="View">
            {(['list', 'calendar'] as const).map((v) => (
              <button key={v} aria-pressed={v === view} className={`btn ${v === view ? 'bg-ink text-white' : 'bg-white'}`} onClick={() => setView(v)}>{v === 'list' ? 'Weekly list' : 'Calendar'}</button>
            ))}
          </div>
          {view === 'list' ? <Weeks key={current.id} plan={current} onLog={setLog} /> : <Calendar key={current.id} plan={current} />}
        </div>
      )}

      {plan && <PlanForm draft={plan} onClose={() => setPlan(null)} />}
      {log && <SessionForm draft={log} onClose={() => setLog(null)} />}
    </>
  )
}

function Topics({ plan }: { plan: SectionPlan }) {
  const d = useData()
  const areas = d.areas(plan.section)
  const targets = areaTargets(plan.total_hours, areas, d.weakSet, plan.is_retake)
  const logged = sessionsFor(plan, d.sessions)
  return (
    <ul className="mt-4 space-y-3">
      {areas.map((a, i) => {
        const done = logged.filter((s) => s.area_id === a.id).reduce((n, s) => n + s.minutes, 0)
        return (
          <li key={a.id}>
            <div className="mb-1 flex justify-between gap-4 text-sm">
              <span className="font-semibold">{a.name}{d.weakSet.has(a.id) && <span className="text-red"> (weak area)</span>}</span>
              <span className="shrink-0 tabular-nums text-soft">{fmtMinutes(done)} of {fmtMinutes(targets[i] * BLOCK)}</span>
            </div>
            <Bar value={done} max={targets[i] * BLOCK} label={`${a.name} progress`} />
          </li>
        )
      })}
    </ul>
  )
}

function Weeks({ plan, onLog }: { plan: SectionPlan; onLog: (d: SessionDraft) => void }) {
  const d = useData()
  const weeks = new Map<string, PlanTask[]>()
  for (const t of d.tasks.filter((t) => t.plan_id === plan.id).sort((a, b) => a.task_date.localeCompare(b.task_date))) {
    const w = weekStart(t.task_date)
    weeks.set(w, [...(weeks.get(w) ?? []), t])
  }
  const thisWeek = weekStart(d.today)
  if (!weeks.size) return <Notice tone="neutral">No study time is left to schedule. Rebalance if you'd like more.</Notice>
  return (
    <div className="space-y-3">
      {[...weeks].map(([w, tasks]) => (
        <details key={w} className="card" open={w === thisWeek}>
          <summary className="flex min-h-8 cursor-pointer flex-wrap items-center justify-between gap-x-4">
            <span className="font-bold">{w === thisWeek ? 'This week' : `${fmtShort(w)} to ${fmtShort(addDays(w, 6))}`}</span>
            <span className="text-sm tabular-nums text-soft">{tasks.filter((t) => t.done).length} of {tasks.length} done, {fmtMinutes(total(tasks))}</span>
          </summary>
          <ul className="mt-2 divide-y divide-line">
            {tasks.map((t) => <TaskRow key={t.id} task={t} section={plan.section} showDate onLog={onLog} />)}
          </ul>
        </details>
      ))}
    </div>
  )
}

function Calendar({ plan }: { plan: SectionPlan }) {
  const d = useData()
  const [month, setMonth] = useState(d.today.slice(0, 8) + '01')
  const [picked, setPicked] = useState(d.today)
  const tasks = d.tasks.filter((t) => t.plan_id === plan.id)
  const first = addDays(month, -((weekday(month) + 6) % 7))
  const end = addMonths(month, 1)
  const days: string[] = []
  for (let x = first; x < end || days.length % 7; x = addDays(x, 1)) days.push(x)
  const title = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(month))
  const chosen = tasks.filter((t) => t.task_date === picked)

  return (
    <section className="card">
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-quiet" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">Back</button>
        <h2 className="text-base">{title}</h2>
        <button className="btn-quiet" onClick={() => setMonth(end)} aria-label="Next month">Next</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => <span key={x} className="py-1 text-soft">{x}</span>)}
        {days.map((x) => {
          const list = tasks.filter((t) => t.task_date === x)
          const exam = x === plan.exam_date
          return (
            <button key={x} onClick={() => setPicked(x)} aria-pressed={x === picked} aria-label={`${fmtDay(x)}${exam ? ', exam day' : ''}${list.length ? `, ${fmtMinutes(total(list))}` : ''}`}
              className={`flex min-h-14 flex-col items-center rounded-lg pt-1 tabular-nums ${exam ? 'bg-ink text-white' : list.length ? (list.every((t) => t.done) ? 'bg-green-tint' : 'bg-brand-tint') : ''} ${x.slice(0, 7) !== month.slice(0, 7) ? 'opacity-40' : ''} ${x === picked ? 'ring-2 ring-brand' : ''} ${x === d.today ? 'font-bold underline' : ''}`}>
              {Number(x.slice(8))}
              <span className="text-xs no-underline">{exam ? 'Exam' : list.length ? `${total(list) / 60}h` : ''}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <p className="font-semibold">{fmtDay(picked)}</p>
        {picked === plan.exam_date ? <p>{plan.section} exam</p> : chosen.length ? chosen.map((t) => <p key={t.id} className="text-sm">{d.areaName(t.area_id)} {t.kind}, {fmtMinutes(t.planned_minutes)}{t.done && ', done'}</p>) : <p className="text-sm text-soft">Nothing scheduled</p>}
      </div>
    </section>
  )
}
