import { useState } from 'react'
import { useData } from '../lib/data'
import { SECTION_NAMES, type Section, type StudySession } from '../lib/types'
import { Field, Form, Notice, Sheet, useSave } from './ui'

export type SessionDraft = Partial<StudySession>

export function SessionForm({ draft, onClose, onSaved }: { draft: SessionDraft; onClose: () => void; onSaved?: () => void }) {
  const d = useData()
  const [section, setSection] = useState<Section>(draft.section ?? d.active[0]?.section ?? d.sections[0])
  const [area, setArea] = useState(draft.area_id ?? d.areas(section)[0].id)
  const [date, setDate] = useState(draft.session_date ?? d.today)
  const [minutes, setMinutes] = useState(String(draft.minutes ?? 60))
  const [score, setScore] = useState(draft.score?.toString() ?? '')
  const save = useSave()

  // Keep a past session's section selectable even if it's no longer in the profile.
  const options = [...new Set([...d.sections, section])]

  const submit = async () => {
    const ok = await save.run(() =>
      d.saveSession(
        {
          section, area_id: area, session_date: date, minutes: Number(minutes),
          score: score === '' ? null : Number(score),
          task_id: draft.task_id ?? null,
        },
        draft.id,
      ),
    )
    if (ok) {
      onSaved?.()
      onClose()
    }
  }

  return (
    <Sheet title={draft.id ? 'Edit session' : 'Log study session'} onClose={onClose}>
      <Form onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Section">
            {(id) => (
              <select id={id} className="input" value={section} disabled={!!draft.task_id}
                onChange={(e) => { const s = e.target.value as Section; setSection(s); setArea(d.areas(s)[0].id) }}>
                {options.map((s) => <option key={s} value={s} title={SECTION_NAMES[s]}>{s}</option>)}
              </select>
            )}
          </Field>
          <Field label="Date">{(id) => <input id={id} type="date" className="input" required max={d.today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        </div>
        <Field label="Topic">
          {(id) => (
            <select id={id} className="input" value={area} disabled={!!draft.task_id} onChange={(e) => setArea(e.target.value)}>
              {d.areas(section).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Minutes">{(id) => <input id={id} type="number" inputMode="numeric" className="input" required min={1} max={1440} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />}</Field>
          <Field label="Practice score % (optional)">{(id) => <input id={id} type="number" inputMode="numeric" className="input" min={0} max={100} step={1} value={score} onChange={(e) => setScore(e.target.value)} />}</Field>
        </div>
        {save.error && <Notice tone="red">{save.error}</Notice>}
        <button className="btn-primary w-full" disabled={save.busy}>Save session</button>
      </Form>
    </Sheet>
  )
}
