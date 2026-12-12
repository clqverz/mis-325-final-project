import { useData } from '../lib/data'
import { DISCIPLINES, SECTION_NAMES, type Discipline, type Profile } from '../lib/types'
import { Field } from './ui'

export type ProfileDraft = Omit<Profile, 'id'>
type Props = { value: ProfileDraft; onChange: (p: ProfileDraft) => void }

const STATES = 'AK AL AR AZ CA CO CT DC DE FL GA GU HI IA ID IL IN KS KY LA MA MD ME MI MN MO MP MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT VA VI VT WA WI WV WY'.split(' ')
const COURSES = ['Becker', 'UWorld', 'Surgent', 'Gleim', 'Another course', 'No course']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const emptyProfile: ProfileDraft = { state: 'WA', discipline: 'BAR', review_course: 'Becker', window_months: 36, hours: [3, 2, 2, 2, 2, 0, 4] }

export function JourneyFields({ value, onChange }: Props) {
  const { ref } = useData()
  const rule = ref.state_rules.find((r) => r.id === value.state)
  return (
    <>
      <Field label="State where you'll apply for your license">
        {(id) => (
          <select id={id} className="input" value={value.state}
            onChange={(e) => {
              const state = e.target.value
              onChange({ ...value, state, window_months: ref.state_rules.find((r) => r.id === state)?.window_months ?? 30 })
            }}>
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </Field>
      <Field
        label="Credit window (months)"
        hint={rule
          ? <>Based on <a className="underline" href={rule.source_url} target="_blank" rel="noreferrer">this published rule</a>. Confirm it with your state board.</>
          : "We haven't verified this state's rule. 30 months is common, so confirm it with your state board."}
      >
        {(id) => <input id={id} type="number" inputMode="numeric" className="input" required min={1} max={120} value={value.window_months || ''} onChange={(e) => onChange({ ...value, window_months: Number(e.target.value) })} />}
      </Field>
      <Field label="Discipline section" hint="You choose one, on top of AUD, FAR and REG.">
        {(id) => (
          <select id={id} className="input" value={value.discipline} onChange={(e) => onChange({ ...value, discipline: e.target.value as Discipline })}>
            {DISCIPLINES.map((x) => <option key={x} value={x}>{x}: {SECTION_NAMES[x]}</option>)}
          </select>
        )}
      </Field>
    </>
  )
}

export function TimeFields({ value, onChange }: Props) {
  const total = value.hours.reduce((a, b) => a + b, 0)
  return (
    <>
      <Field label="Review course">
        {(id) => <select id={id} className="input" value={value.review_course} onChange={(e) => onChange({ ...value, review_course: e.target.value })}>{COURSES.map((c) => <option key={c}>{c}</option>)}</select>}
      </Field>
      <fieldset>
        <legend className="label">Hours you can study each day</legend>
        <div className="divide-y divide-line">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <label key={i} className="flex min-h-12 items-center justify-between gap-4 py-1">
              {DAYS[i]}
              <input type="number" inputMode="decimal" className="input !w-24 text-right tabular-nums" required min={0} max={16} step={0.25}
                value={value.hours[i]} onFocus={(e) => e.target.select()}
                onChange={(e) => onChange({ ...value, hours: value.hours.map((h, j) => (j === i ? Number(e.target.value) : h)) })} />
            </label>
          ))}
        </div>
        <p className="hint">{total > 0 ? `${total} hours a week` : 'Add time on at least one day to build a plan.'}</p>
      </fieldset>
    </>
  )
}
