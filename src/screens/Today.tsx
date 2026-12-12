import { useState } from 'react'
import { AttemptForm } from '../components/AttemptForm'
import { PlanForm, type PlanDraft } from '../components/PlanForm'
import { PlanAlert } from '../components/PlanAlert'
import { SessionForm, type SessionDraft } from '../components/SessionForm'
import { TaskRow } from '../components/TaskRow'
import { TipCard } from '../components/TipCard'
import { Bar, Notice } from '../components/ui'
import { WindowRuler } from '../components/WindowRuler'
import { useData } from '../lib/data'
import { addDays, daysBetween, fmtDate, fmtDay, fmtMinutes, weekStart } from '../lib/dates'
import { streak } from '../lib/progress'
import { useTimer } from '../lib/timer'
import type { ExamAttempt } from '../lib/types'

const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':')

export function Today() {
  const d = useData()
  const timer = useTimer()
  const [log, setLog] = useState<{ draft: SessionDraft; fromTimer?: boolean } | null>(null)
  const [plan, setPlan] = useState<PlanDraft | null>(null)
  const [attempt, setAttempt] = useState<Partial<ExamAttempt> | null>(null)

  const sectionOf = new Map(d.active.map((p) => [p.id, p.section]))
  const todays = d.tasks.filter((t) => t.task_date === d.today && sectionOf.has(t.plan_id))
  const left = todays.filter((t) => !t.done).reduce((a, t) => a + t.planned_minutes, 0)
  const next = d.tasks.filter((t) => t.task_date > d.today && !t.done && sectionOf.has(t.plan_id)).sort((a, b) => a.task_date.localeCompare(b.task_date))[0]

  const monday = weekStart(d.today)
  const inWeek = (date: string) => date >= monday && date < addDays(monday, 7)
  const weekDone = d.sessions.filter((s) => inWeek(s.session_date)).reduce((a, s) => a + s.minutes, 0)
  const weekGoal = d.tasks.filter((t) => sectionOf.has(t.plan_id) && inWeek(t.task_date)).reduce((a, t) => a + t.planned_minutes, 0)
  const days = streak(d.sessions, d.today)
  const unrecorded = d.plans.filter((p) => p.exam_date < d.today && !d.attempts.some((a) => a.section === p.section && a.exam_date >= p.start_date))

  return (
    <>
      <header className="mb-4">
        <h1 className="text-2xl">{fmtDay(d.today)}</h1>
        {d.active.map((p) => {
          const n = daysBetween(d.today, p.exam_date)
          return <p key={p.id} className="text-soft"><strong className="text-ink">{p.section}</strong> exam {n === 0 ? 'is today' : n === 1 ? 'is tomorrow' : `in ${n} days`}, {fmtDate(p.exam_date)}</p>
        })}
      </header>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <section className="card order-1 lg:order-none"><WindowRuler /></section>

        <div className="order-4 space-y-4 lg:order-none lg:row-span-3">
          <section className="card">
            <h2 className="text-base">This week</h2>
            <p className="mt-1 mb-2 tabular-nums"><span className="text-2xl font-bold">{fmtMinutes(weekDone)}</span>{weekGoal > 0 && <span className="text-soft"> of {fmtMinutes(weekGoal)} planned</span>}</p>
            <Bar value={weekDone} max={weekGoal} label="Study time this week" />
            <p className="mt-3">{days > 0 ? <><strong>{days}-day streak.</strong> {d.sessions.some((s) => s.session_date === d.today) ? 'Today is logged.' : 'Log anything today to keep it.'}</> : 'Log a session to start a streak.'}</p>
          </section>
          <div className="hidden lg:block"><TipCard /></div>
        </div>

        <div className="order-2 space-y-4 empty:hidden lg:order-none">
          {timer.timer && (
            <section className="rounded-2xl bg-ink p-5 text-white">
              <p className="text-sm">{timer.timer.section}: {d.areaName(timer.timer.area_id)}</p>
              <p className="my-2 text-4xl font-bold tabular-nums" role="timer">{clock(timer.seconds)}</p>
              <div className="flex gap-2">
                <button className="btn bg-white text-ink" onClick={() => { const t = timer.timer!; setLog({ draft: { section: t.section, area_id: t.area_id, task_id: d.tasks.some((x) => x.id === t.task_id) ? t.task_id : null, minutes: timer.minutes }, fromTimer: true }) }}>Finish and log</button>
                <button className="btn text-white underline" onClick={() => { if (confirm('Discard this timer without logging it?')) timer.clear() }}>Discard</button>
              </div>
            </section>
          )}
          {unrecorded.map((p) => (
            <Notice key={p.id} tone="yellow">
              <p className="mb-2 font-semibold">Your {p.section} exam date was {fmtDate(p.exam_date)}. How did it go?</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn bg-white" onClick={() => setAttempt({ section: p.section, exam_date: p.exam_date })}>Record exam</button>
                <button className="btn underline" onClick={() => setPlan({ section: p.section })}>I moved it</button>
              </div>
            </Notice>
          ))}
          {d.active.map((p) => <PlanAlert key={p.id} plan={p} onFix={() => setPlan({ section: p.section, rebalance: true })} />)}
        </div>

        <section className="card order-3 lg:order-none">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg">Today's study</h2>
            {left > 0 && <span className="tabular-nums text-soft">{fmtMinutes(left)} left</span>}
          </div>
          {todays.length > 0 ? (
            <ul className="mt-1 divide-y divide-line">
              {todays.map((t) => (
                <TaskRow key={t.id} task={t} section={sectionOf.get(t.plan_id)!} onLog={(draft) => setLog({ draft })}
                  onStart={timer.timer ? undefined : () => timer.start({ section: sectionOf.get(t.plan_id)!, area_id: t.area_id, task_id: t.id })} />
              ))}
            </ul>
          ) : (
            <p className="my-3 text-soft">
              {next ? `Nothing scheduled today. Next up: ${d.areaName(next.area_id)} on ${fmtDay(next.task_date)}.`
                : d.active.length ? 'Nothing left to schedule. Use the time for practice questions.'
                : 'Create a study plan to see what to work on each day.'}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {d.active.length === 0 && !d.window.complete && <button className="btn-primary flex-1" onClick={() => setPlan({})}>Create a study plan</button>}
            <button className="btn-quiet flex-1" onClick={() => setLog({ draft: {} })}>Log other study</button>
          </div>
        </section>
        <div className="order-5 lg:hidden"><TipCard /></div>
      </div>

      {log && <SessionForm draft={log.draft} onClose={() => setLog(null)} onSaved={log.fromTimer ? timer.clear : undefined} />}
      {plan && <PlanForm draft={plan} onClose={() => setPlan(null)} />}
      {attempt && <AttemptForm draft={attempt} onClose={() => setAttempt(null)} />}
    </>
  )
}
