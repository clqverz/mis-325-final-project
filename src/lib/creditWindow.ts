import { addDays, addMonths, daysBetween, fmtDate } from './dates'
import { expectedRelease, lastPublished, windowOn } from './examDates'
import { isCore, PASSING_SCORE, type ExamAttempt, type Reference, type Section } from './types'

/** Any Discipline fills the fourth slot. */
const slot = (s: Section) => (isCore(s) ? s : 'DISCIPLINE')

export interface CreditWindow {
  start: string | null
  deadline: string | null
  complete: boolean
  /** Attempts whose credit still counts. */
  valid: ExamAttempt[]
  expired: ExamAttempt[]
}

/**
 * The window opens on the release date of the first passing score. All four sections must be
 * passed, meaning their scores are released, by its end. If not, the oldest pass expires and
 * the window restarts from the next one.
 */
export function creditWindow(attempts: ExamAttempt[], months: number, today: string): CreditWindow {
  const valid = attempts
    .filter((a) => a.score !== null && a.score >= PASSING_SCORE && a.release_date !== null && a.release_date <= today)
    .sort((a, b) => a.release_date!.localeCompare(b.release_date!))
  const expired: ExamAttempt[] = []
  while (valid.length) {
    const start = valid[0].release_date!
    const deadline = addMonths(start, months)
    const inside = new Set(valid.filter((a) => a.release_date! <= deadline).map((a) => slot(a.section)))
    if (inside.size === 4) return { start, deadline, complete: true, valid, expired }
    if (today <= deadline) return { start, deadline, complete: false, valid, expired }
    expired.push(valid.shift()!)
  }
  return { start: null, deadline: null, complete: false, valid, expired }
}

export type Risk = 'green' | 'yellow' | 'red'
export const SAFE_MARGIN_DAYS = 60

/** Latest exam date whose score should still arrive by the deadline; null if none. */
export function latestSafeDate(section: Section, deadline: string, today: string, ref: Reference): string | null {
  const last = lastPublished(section, ref)
  for (let d = deadline < last ? deadline : last; d >= today; d = addDays(d, -1)) {
    if (!windowOn(section, d, ref)) continue
    const release = expectedRelease(section, d, ref)
    if (release && release <= deadline) return d
  }
  return null
}

/** Whether a section that isn't passed yet still fits in the window. */
export function sectionRisk(section: Section, examDate: string | null, w: CreditWindow, today: string, ref: Reference): { risk: Risk; message: string } | null {
  if (!w.deadline || w.complete) return null
  if (examDate) {
    const release = expectedRelease(section, examDate, ref)
    if (!release) return { risk: 'yellow', message: 'Score release date not published yet' }
    const margin = daysBetween(release, w.deadline)
    if (margin < 0) return { risk: 'red', message: 'Score would arrive after your window closes' }
    if (margin < SAFE_MARGIN_DAYS) return { risk: 'yellow', message: `Only ${margin} days to spare` }
    return { risk: 'green', message: `${margin} days to spare` }
  }
  // With no date planned, only warn when time is actually running out.
  if (w.deadline > lastPublished(section, ref)) return null
  const safe = latestSafeDate(section, w.deadline, today, ref)
  if (!safe) return { risk: 'red', message: 'No exam date left that fits your window' }
  if (daysBetween(today, safe) < SAFE_MARGIN_DAYS) return { risk: 'yellow', message: `Take it by ${fmtDate(safe)} to stay inside your window` }
  return null
}
