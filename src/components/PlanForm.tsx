import { useState } from 'react'
import { sectionRisk } from '../lib/creditWindow'
import { useData } from '../lib/data'
import { addDays, daysBetween, fmtDate, fmtMinutes } from '../lib/dates'
import { examDateProblem, lastPublished } from '../lib/examDates'
import { suggestDate } from '../lib/schedule'
import { DEFAULT_HOURS, SECTION_NAMES, type Section } from '../lib/types'
import { Badge, Field, Form, Notice, RISK_WORD, Sheet, useSave } from './ui'

export interface PlanDraft { section?: Section; retake?: boolean; rebalance?: boolean }

/** Fields and live preview shared by onboarding and the plan sheet. */
export function PlanFields({ initial, hours, submitLabel, onDone }: { initial: PlanDraft; hours?: number[]; submitLabel: string; onDone: () => void }) {
  const d = useData()
  const valid = new Set(d.window.valid.map((a) => a.section))
  const open = d.sections.filter((s) => !valid.has(s))
  const first = initial.section ?? open.find((s) => !d.active.some((p) => p.section === s)) ?? open[0] ?? d.sections[0]
  const startFor = (s: Section) => {
    const current = d.active.find((p) => p.section === s)
    const retake = current?.is_retake ?? !!initial.retake
    return { exam_date: current?.exam_date ?? '', total: String(current?.total_hours ?? Math.round(DEFAULT_HOURS[s] * (retake ? 0.6 : 1))), retake }
  }
  const [section, setSection] = useState<Section>(first)
  const [form, setForm] = useState(() => startFor(first))
  const save = useSave()

  const current = d.active.find((p) => p.section === section) ?? null
  const total = Number(form.total)
  const tooSoon = form.exam_date !== '' && form.exam_date <= d.today
  const problem = form.exam_date ? (tooSoon ? 'Pick a date after today.' : examDateProblem(section, form.exam_date, d.ref)) : null
  const canDraft = total > 0 && total <= 1000

  const request = { section, exam_date: form.exam_date || d.today, total_hours: total, is_retake: form.retake }
  const draft = canDraft ? d.draft(request, current, hours) : null
  const avail = hours ?? d.profile?.hours ?? []
  const suggestion = draft && (!form.exam_date || problem || draft.shortMinutes > 0)
    ? suggestDate(draft.need, d.today, avail, draft.busy, (x) => !examDateProblem(section, x, d.ref))
    : null
  const good = draft && form.exam_date && !problem
  const weeks = good ? Math.max(1, daysBetween(d.today, form.exam_date) / 7) : 1
  const weekly = good ? draft.tasks.reduce((a, t) => a + t.planned_minutes, 0) / weeks : 0
  const before = current ? d.tasks.filter((t) => t.plan_id === current.id && !t.done && t.task_date >= d.today).reduce((a, t) => a + t.planned_minutes, 0) / Math.max(1, daysBetween(d.today, current.exam_date) / 7) : null
  const round = (m: number) => fmtMinutes(Math.round(m / 15) * 15)
  const risk = good ? sectionRisk(section, form.exam_date, d.window, d.today, d.ref) : null

  return (
    <Form onSubmit={async () => { if (good && (await save.run(() => d.savePlan(request, hours)))) onDone() }}>
      <Field label="Section" hint={SECTION_NAMES[section]}>
        {(id) => (
          <select id={id} className="input" value={section} disabled={!!initial.section}
            onChange={(e) => { const s = e.target.value as Section; setSection(s); setForm(startFor(s)) }}>
            {(initial.section ? [initial.section] : open.length ? open : d.sections).map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </Field>
      <Field label="Exam date">
        {(id) => <input id={id} type="date" className="input" required min={addDays(d.today, 1)} max={lastPublished(section, d.ref)} value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />}
      </Field>
      <Field label="Total study hours" hint="A starting point you can change. Use your review course's estimate if it gives one.">
        {(id) => <input id={id} type="number" inputMode="numeric" className="input" required min={1} max={1000} value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} />}
      </Field>

      {problem && <Notice tone="red">{problem}</Notice>}
      {good && draft.shortMinutes > 0 && (
        <Notice tone="yellow">This date is too soon: {fmtMinutes(draft.shortMinutes)} of study won't fit in the hours you have available.</Notice>
      )}
      {suggestion && (
        <button type="button" className="btn-quiet w-full" onClick={() => setForm({ ...form, exam_date: suggestion })}>
          Use earliest date that fits: {fmtDate(suggestion)}
        </button>
      )}
      {draft && !suggestion && draft.shortMinutes > 0 && good && <Notice tone="red">No published exam date leaves enough time. Try fewer hours, or add study time in your profile.</Notice>}
      {good && (
        <div className="rounded-xl bg-ground px-4 py-3 text-sm">
          <p className="font-semibold">
            {before !== null ? `About ${round(before)} a week now, ${round(weekly)} a week after this change` : `About ${round(weekly)} of study a week`}
          </p>
          <p className="text-soft">
            {current ? 'Finished tasks stay as they are. Only unfinished ones move.' : 'Split across topics by exam weight, with the final stretch saved for review.'}
          </p>
          {risk && <p className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={risk.risk}>{RISK_WORD[risk.risk]}</Badge> {risk.message}</p>}
        </div>
      )}
      {save.error && <Notice tone="red">{save.error}</Notice>}
      <button className="btn-primary w-full" disabled={save.busy || !good}>{good && draft.shortMinutes > 0 ? `${submitLabel} anyway` : submitLabel}</button>
    </Form>
  )
}

export function PlanForm({ draft, onClose }: { draft: PlanDraft; onClose: () => void }) {
  const title = draft.rebalance ? `Rebalance ${draft.section}` : draft.retake ? `Plan your ${draft.section} retake` : draft.section ? `${draft.section} study plan` : 'New study plan'
  return (
    <Sheet title={title} onClose={onClose}>
      <PlanFields initial={draft} submitLabel={draft.rebalance ? 'Rebalance plan' : 'Save plan'} onDone={onClose} />
    </Sheet>
  )
}
