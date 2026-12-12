// Calendar dates are 'YYYY-MM-DD' strings, so time zones and daylight saving never shift a day.
const DAY = 86_400_000

const toMs = (iso: string) => Date.parse(iso + 'T00:00:00Z')
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function today(): string {
  const d = new Date()
  return fromMs(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}
export const addDays = (iso: string, n: number) => fromMs(toMs(iso) + n * DAY)
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY)
/** 0 = Sunday */
export const weekday = (iso: string) => new Date(toMs(iso)).getUTCDay()
/** Monday of the week containing the date. */
export const weekStart = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7))

/** Adds months, clamping to the last day of a shorter month (Jan 31 + 1 month = Feb 28). */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return fromMs(Date.UTC(y, m - 1 + n, Math.min(d, lastDay)))
}

const format = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(toMs(iso))
export const fmtDate = (iso: string) => format(iso, { month: 'short', day: 'numeric', year: 'numeric' })
export const fmtShort = (iso: string) => format(iso, { month: 'short', day: 'numeric' })
export const fmtDay = (iso: string) => format(iso, { weekday: 'short', month: 'short', day: 'numeric' })

export function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`
}
