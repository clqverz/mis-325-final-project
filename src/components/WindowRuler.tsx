import { sectionRisk } from '../lib/creditWindow'
import { useData } from '../lib/data'
import { addMonths, daysBetween, fmtDate } from '../lib/dates'
import { expectedRelease } from '../lib/examDates'
import { Badge, RISK_WORD, type Tone } from './ui'

/** Worst status across the sections still to pass. Only "On track" once every one has a date. */
function useOverall(): { tone: Tone; label: string } | null {
  const d = useData()
  const settled = new Set([...d.window.valid, ...d.attempts.filter((a) => a.score === null)].map((a) => a.section))
  const open = d.sections.filter((s) => !settled.has(s)).map((s) => {
    const date = d.active.find((p) => p.section === s)?.exam_date ?? null
    return { date, risk: sectionRisk(s, date, d.window, d.today, d.ref)?.risk }
  })
  const worst = (['red', 'yellow'] as const).find((r) => open.some((o) => o.risk === r))
  if (worst) return { tone: worst, label: RISK_WORD[worst] }
  const undated = open.filter((o) => !o.date).length
  if (undated) return { tone: 'neutral', label: `${undated} ${undated === 1 ? 'section needs a date' : 'sections need dates'}` }
  return open.length ? { tone: 'green', label: RISK_WORD.green } : null
}

/** The credit window drawn as a ruler: one tick per month, with a flag where each planned score should land. */
export function WindowRuler({ detailed = false }: { detailed?: boolean }) {
  const d = useData()
  const overall = useOverall()
  const { start, deadline, complete } = d.window

  if (complete) return <p className="text-lg font-bold">You've passed all four sections inside your window. Congratulations!</p>
  if (!start || !deadline)
    return (
      <div>
        <p className="font-bold">Your credit window hasn't started</p>
        <p className="text-sm text-soft">It opens when your first passing score is released. You'll then have {d.profile!.window_months} months to pass the rest.</p>
      </div>
    )

  const total = daysBetween(start, deadline)
  const at = (date: string) => Math.min(100, Math.max(0, (daysBetween(start, date) / total) * 100))
  const left = daysBetween(d.today, deadline)
  const months = d.profile!.window_months
  const flags = d.active.flatMap((p) => {
    const release = expectedRelease(p.section, p.exam_date, d.ref)
    return release ? [{ section: p.section, release }] : []
  })

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="text-2xl font-bold tabular-nums">{left.toLocaleString()} {left === 1 ? 'day' : 'days'}</span>{' '}
          <span className="text-soft">left in your credit window</span>
        </p>
        {overall && <Badge tone={overall.tone}>{overall.label}</Badge>}
      </div>
      <div className="relative mt-3 h-6" aria-hidden="true">
        <div className="absolute inset-x-0 bottom-0 h-3 overflow-hidden rounded-sm bg-brand-tint">
          <div className="h-full bg-brand" style={{ width: `${at(d.today)}%` }} />
        </div>
        {Array.from({ length: months + 1 }, (_, i) => (
          <span key={i} className={`absolute bottom-0 w-px bg-ink/35 ${i % 6 === 0 ? 'h-5' : 'h-3'}`} style={{ left: `${at(addMonths(start, i))}%` }} />
        ))}
        {flags.map((f) => <span key={f.section} className="absolute bottom-0 h-6 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${at(f.release)}%` }} />)}
      </div>
      <p className="mt-1 flex justify-between text-sm text-soft"><span>{fmtDate(start)}</span><span>{fmtDate(deadline)}</span></p>
      {detailed && flags.length > 0 && (
        <p className="mt-2 text-sm text-soft">Dark markers show expected scores: {flags.map((f) => `${f.section} ${fmtDate(f.release)}`).join(', ')}.</p>
      )}
    </div>
  )
}
