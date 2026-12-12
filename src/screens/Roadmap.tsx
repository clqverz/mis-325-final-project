import { useState } from 'react'
import { AttemptForm } from '../components/AttemptForm'
import { PlanForm, type PlanDraft } from '../components/PlanForm'
import { Badge, RISK_WORD, useSave, type Tone } from '../components/ui'
import { WindowRuler } from '../components/WindowRuler'
import { sectionRisk } from '../lib/creditWindow'
import { useData, type Data } from '../lib/data'
import { fmtDate } from '../lib/dates'
import { expectedRelease } from '../lib/examDates'
import { sessionsFor } from '../lib/progress'
import { PASSING_SCORE, SECTION_NAMES, type ExamAttempt, type Section } from '../lib/types'

function statusOf(d: Data, s: Section): { label: string; tone: Tone; detail: string; failed?: boolean } {
  const passed = d.window.valid.find((a) => a.section === s)
  if (passed) return { label: 'Passed', tone: 'green', detail: `Scored ${passed.score}, released ${fmtDate(passed.release_date!)}` }
  const plan = d.active.find((p) => p.section === s)
  if (plan) {
    const studying = sessionsFor(plan, d.sessions).length > 0
    return { label: studying ? 'Studying' : 'Scheduled', tone: 'neutral', detail: `Exam on ${fmtDate(plan.exam_date)}` }
  }
  const latest = d.attempts.filter((a) => a.section === s).sort((a, b) => b.exam_date.localeCompare(a.exam_date))[0]
  if (latest) {
    if (latest.score === null) {
      const due = expectedRelease(s, latest.exam_date, d.ref)
      return { label: 'Awaiting score', tone: 'neutral', detail: due ? `Expected around ${fmtDate(due)}` : `Taken ${fmtDate(latest.exam_date)}` }
    }
    if (latest.score < PASSING_SCORE) return { label: 'Retake needed', tone: 'red', detail: `Scored ${latest.score} on ${fmtDate(latest.exam_date)}`, failed: true }
    return { label: 'Expired', tone: 'red', detail: `Credit from ${fmtDate(latest.release_date!)} ran out`, failed: true }
  }
  return { label: 'Not started', tone: 'neutral', detail: 'No exam date yet' }
}

export function Roadmap() {
  const d = useData()
  const [plan, setPlan] = useState<PlanDraft | null>(null)
  const [attempt, setAttempt] = useState<Partial<ExamAttempt> | null>(null)
  const del = useSave()
  const history = [...d.attempts].sort((a, b) => b.exam_date.localeCompare(a.exam_date))

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Roadmap</h1>
        <button className="btn-primary" onClick={() => setAttempt({})}>Record an exam</button>
      </header>
      <section className="card mb-4"><WindowRuler detailed /></section>

      <ol className="space-y-3">
        {d.sections.map((s) => {
          const st = statusOf(d, s)
          const active = d.active.find((p) => p.section === s)
          const waiting = d.attempts.find((a) => a.section === s && a.score === null)
          const done = st.label === 'Passed'
          const risk = done || st.label === 'Awaiting score' ? null : sectionRisk(s, active?.exam_date ?? null, d.window, d.today, d.ref)
          return (
            <li key={s} className="card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg">{s}</h2>
                  <p className="text-sm text-soft">{SECTION_NAMES[s]}</p>
                </div>
                <Badge tone={st.tone}>{st.label}</Badge>
              </div>
              <p className="mt-2">{st.detail}</p>
              {risk && <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><Badge tone={risk.risk}>{RISK_WORD[risk.risk]}</Badge>{risk.message}</p>}
              {waiting ? (
                <button className="btn-quiet mt-3" onClick={() => setAttempt(waiting)}>Enter score</button>
              ) : !done && !active ? (
                <button className="btn-quiet mt-3" onClick={() => setPlan({ section: s, retake: st.failed })}>{st.failed ? 'Make a retake plan' : 'Make a plan'}</button>
              ) : null}
            </li>
          )
        })}
      </ol>

      {history.length > 0 && (
        <section className="card mt-4">
          <h2 className="text-lg">Exam history</h2>
          <ul className="divide-y divide-line">
            {history.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <span>
                  <strong>{a.section}</strong> {fmtDate(a.exam_date)}: {a.score === null ? 'awaiting score' : `${a.score}, ${a.score < PASSING_SCORE ? 'not passed' : d.window.expired.includes(a) ? 'passed, credit expired' : 'passed'}`}
                </span>
                <span>
                  <button className="min-h-11 px-2 font-semibold text-brand" aria-label={`Edit ${a.section} exam`} onClick={() => setAttempt(a)}>Edit</button>
                  <button className="min-h-11 px-2 font-semibold text-red" aria-label={`Delete ${a.section} exam`} disabled={del.busy} onClick={() => { if (confirm(`Delete this ${a.section} result?`)) void del.run(() => d.deleteAttempt(a.id)) }}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
          {del.error && <p className="text-sm text-red">{del.error}</p>}
        </section>
      )}

      {plan && <PlanForm draft={plan} onClose={() => setPlan(null)} />}
      {attempt && <AttemptForm draft={attempt} onClose={() => setAttempt(null)} />}
    </>
  )
}
