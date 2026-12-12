import { fmtDate } from './dates'
import { isCore, type ExamWindow, type Reference, type Section } from './types'

const group = (s: Section) => (isCore(s) ? 'core' : 'discipline')

export function windowsFor(section: Section, ref: Reference): ExamWindow[] {
  return ref.exam_windows
    .filter((w) => w.exam_group === group(section))
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on))
}

export const windowOn = (section: Section, date: string, ref: Reference) =>
  windowsFor(section, ref).find((w) => date >= w.starts_on && date <= w.ends_on)

/** Last exam date AICPA has published for this section. */
export const lastPublished = (section: Section, ref: Reference) => windowsFor(section, ref).at(-1)?.ends_on ?? ''

/** Explains why an exam can't be taken on a date, or returns null if it can. */
export function examDateProblem(section: Section, date: string, ref: Reference): string | null {
  if (windowOn(section, date, ref)) return null
  if (date > lastPublished(section, ref)) return `Exam dates after ${fmtDate(lastPublished(section, ref))} haven't been published yet.`
  const next = windowsFor(section, ref).find((w) => w.starts_on > date)
  return `${section} isn't offered on ${fmtDate(date)}.` + (next ? ` The next window is ${fmtDate(next.starts_on)} to ${fmtDate(next.ends_on)}.` : '')
}

/**
 * AICPA's target score release date for an exam date, or null if unknown.
 * Rolling Core releases depend on when AICPA receives the exam file; we assume it arrives on exam day.
 */
export function expectedRelease(section: Section, date: string, ref: Reference): string | null {
  const w = windowOn(section, date, ref)
  if (!w) return null
  if (w.target_release) return w.target_release
  return (
    [...ref.score_releases]
      .sort((a, b) => a.received_by.localeCompare(b.received_by))
      .find((r) => r.received_by >= date)?.target_release ?? null
  )
}
