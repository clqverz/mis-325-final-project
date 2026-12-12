import { useState } from 'react'
import { useData } from '../lib/data'
import { fmtDate } from '../lib/dates'
import { expectedRelease } from '../lib/examDates'
import { SECTION_NAMES, type ExamAttempt, type Section } from '../lib/types'
import { Field, Form, Notice, Sheet, useSave } from './ui'

const ALL: Section[] = ['AUD', 'FAR', 'REG', 'BAR', 'ISC', 'TCP']

export function AttemptForm({ draft, onClose }: { draft: Partial<ExamAttempt>; onClose: () => void }) {
  const d = useData()
  const [section, setSection] = useState<Section>(draft.section ?? d.sections[0])
  const [examDate, setExamDate] = useState(draft.exam_date ?? '')
  const [score, setScore] = useState(draft.score?.toString() ?? '')
  const [release, setRelease] = useState(draft.release_date ?? '')
  const save = useSave()

  const expected = examDate ? expectedRelease(section, examDate, d.ref) : null
  const hasScore = score !== ''
  const releaseDate = release || (expected && expected <= d.today ? expected : '')

  const submit = async () => {
    const ok = await save.run(() =>
      d.saveAttempt({ section, exam_date: examDate, score: hasScore ? Number(score) : null, release_date: hasScore ? releaseDate : null }, draft.id),
    )
    if (ok) onClose()
  }

  return (
    <Sheet title={draft.id ? 'Edit exam result' : 'Record an exam'} onClose={onClose}>
      <Form onSubmit={submit}>
        <Field label="Section" hint={SECTION_NAMES[section]}>
          {(id) => <select id={id} className="input" value={section} onChange={(e) => setSection(e.target.value as Section)}>{ALL.map((s) => <option key={s}>{s}</option>)}</select>}
        </Field>
        <Field label="Exam date">{(id) => <input id={id} type="date" className="input" required max={d.today} value={examDate} onChange={(e) => setExamDate(e.target.value)} />}</Field>
        <Field label="Score" hint="Leave blank if you're still waiting. 75 or higher passes.">
          {(id) => <input id={id} type="number" inputMode="numeric" className="input" min={0} max={99} step={1} value={score} onChange={(e) => setScore(e.target.value)} />}
        </Field>
        {hasScore ? (
          <Field label="Score release date" hint="Your credit window is based on this date, so check it against your score notice.">
            {(id) => <input id={id} type="date" className="input" required min={examDate} max={d.today} value={releaseDate} onChange={(e) => setRelease(e.target.value)} />}
          </Field>
        ) : (
          expected && <Notice tone="neutral">Score expected around {fmtDate(expected)}. This is AICPA's target date and can change.</Notice>
        )}
        {save.error && <Notice tone="red">{save.error}</Notice>}
        <button className="btn-primary w-full" disabled={save.busy}>Save exam</button>
      </Form>
    </Sheet>
  )
}
