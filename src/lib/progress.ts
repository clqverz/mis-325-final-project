import { addDays } from './dates'
import { areaTargets, BLOCK, type Busy } from './schedule'
import { PASSING_SCORE, type BlueprintArea, type ExamAttempt, type PlanTask, type SectionPlan, type StudySession } from './types'

const minutes = (xs: StudySession[]) => xs.reduce((a, s) => a + s.minutes, 0)

/** Areas averaging under 75% across at least two scored sessions. */
export function weakAreas(sessions: StudySession[]): { area_id: string; average: number; count: number }[] {
  const scores = new Map<string, number[]>()
  for (const s of sessions) if (s.score !== null) scores.set(s.area_id, [...(scores.get(s.area_id) ?? []), s.score])
  return [...scores]
    .map(([area_id, xs]) => ({ area_id, average: xs.reduce((a, b) => a + b, 0) / xs.length, count: xs.length }))
    .filter((a) => a.count >= 2 && a.average < PASSING_SCORE)
    .sort((a, b) => a.average - b.average)
}

/** Consecutive days studied, ending today, or yesterday if today isn't logged yet. */
export function streak(sessions: StudySession[], today: string): number {
  const days = new Set(sessions.map((s) => s.session_date))
  let d = days.has(today) ? today : addDays(today, -1)
  let n = 0
  for (; days.has(d); d = addDays(d, -1)) n++
  return n
}

/** A plan is active until its exam day passes or an attempt is recorded for it. */
export const isActive = (p: SectionPlan, attempts: ExamAttempt[], today: string) =>
  p.exam_date >= today && !attempts.some((a) => a.section === p.section && a.exam_date >= p.start_date)

export const sessionsFor = (p: SectionPlan, sessions: StudySession[]) =>
  sessions.filter((s) => s.section === p.section && s.session_date >= p.start_date)

/** Compares logged time with what was planned before today, since the last rebalance. */
export function pace(plan: SectionPlan, tasks: PlanTask[], sessions: StudySession[], today: string) {
  const planned = tasks
    .filter((t) => t.plan_id === plan.id && t.task_date >= plan.baseline_date && t.task_date < today)
    .reduce((a, t) => a + t.planned_minutes, 0)
  const actual = minutes(sessionsFor(plan, sessions).filter((s) => s.session_date >= plan.baseline_date))
  return { planned, actual, behind: planned >= 60 && actual < planned * 0.8 }
}

/** Blocks still needed per area after subtracting what's been logged. */
export function remainingNeed(plan: Pick<SectionPlan, 'total_hours' | 'is_retake'>, areas: BlueprintArea[], logged: StudySession[], weak: Set<string>): number[] {
  return areaTargets(plan.total_hours, areas, weak, plan.is_retake).map((blocks, i) =>
    Math.max(0, blocks - Math.round(minutes(logged.filter((s) => s.area_id === areas[i].id)) / BLOCK)),
  )
}

/** Time already taken: unfinished tasks in other active plans, plus anything logged today. */
export function busyMinutes(section: string, plans: SectionPlan[], tasks: PlanTask[], sessions: StudySession[], today: string): Busy {
  const others = new Set(plans.filter((p) => p.section !== section).map((p) => p.id))
  const busy: Busy = {}
  const add = (date: string, m: number) => (busy[date] = (busy[date] ?? 0) + m)
  for (const t of tasks) if (!t.done && others.has(t.plan_id) && t.task_date >= today) add(t.task_date, t.planned_minutes)
  add(today, minutes(sessions.filter((s) => s.session_date === today)))
  return busy
}
