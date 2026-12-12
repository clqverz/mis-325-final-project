import { useData } from '../lib/data'
import { fmtMinutes, weekday } from '../lib/dates'
import { pace } from '../lib/progress'
import type { SectionPlan } from '../lib/types'
import { Notice } from './ui'

/** Offers a rebalance when the user is behind or has cut their available hours. Never changes anything by itself. */
export function PlanAlert({ plan, onFix }: { plan: SectionPlan; onFix: () => void }) {
  const d = useData()
  const p = pace(plan, d.tasks, d.sessions, d.today)

  const active = new Set(d.active.map((x) => x.id))
  const load: Record<string, number> = {}
  for (const t of d.tasks) if (active.has(t.plan_id) && !t.done && t.task_date > d.today) load[t.task_date] = (load[t.task_date] ?? 0) + t.planned_minutes
  const overbooked = d.tasks.some((t) => t.plan_id === plan.id && !t.done && load[t.task_date] > d.profile!.hours[weekday(t.task_date)] * 60)

  if (!p.behind && !overbooked) return null
  return (
    <Notice tone="yellow">
      <p className="font-semibold">
        {p.behind ? `You're ${fmtMinutes(p.planned - p.actual)} behind on ${plan.section}` : `Your ${plan.section} plan needs more time than you have available`}
      </p>
      <p className="mb-2">Rebalancing spreads what's left across the days until your exam. You'll see the change before it's saved.</p>
      <button className="btn bg-white" onClick={onFix}>Preview a new schedule</button>
    </Notice>
  )
}
