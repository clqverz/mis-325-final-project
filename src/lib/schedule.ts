import { addDays, daysBetween, weekday } from './dates'
import type { BlueprintArea, PlanTask } from './types'

/** Everything is scheduled in 15-minute blocks so totals always add up exactly. */
export const BLOCK = 15
const REVIEW_SHARE = 0.15
const WEAK_REVIEW_BOOST = 0.25
const RETAKE_WEAK_FOCUS = 1.5

export type DraftTask = Omit<PlanTask, 'id' | 'plan_id'>
/** Minutes already spoken for on a date (other plans, or study already done today). */
export type Busy = Record<string, number>

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const midWeight = (a: BlueprintArea) => (a.weight_min + a.weight_max) / 2

/** Splits a whole number of blocks in proportion to weights, with no rounding loss. */
export function split(total: number, weights: number[]): number[] {
  const all = sum(weights)
  if (all <= 0 || total <= 0) return weights.map(() => 0)
  const exact = weights.map((w) => (total * w) / all)
  const out = exact.map(Math.floor)
  const order = exact.map((x, i) => [x - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let k = 0, left = total - sum(out); k < left; k++) out[order[k][1]]++
  return out
}

/** Blocks needed per area for the whole plan. Weak areas get extra review; retakes also shift study toward them. */
export function areaTargets(totalHours: number, areas: BlueprintArea[], weak: Set<string>, retake: boolean): number[] {
  const weights = areas.map((a) => midWeight(a) * (retake && weak.has(a.id) ? RETAKE_WEAK_FOCUS : 1))
  return split(Math.round((totalHours * 60) / BLOCK), weights).map((n, i) =>
    weak.has(areas[i].id) ? n + Math.ceil(n * REVIEW_SHARE * WEAK_REVIEW_BOOST) : n,
  )
}

const dayBlocks = (date: string, hours: number[], busy: Busy) =>
  Math.max(0, Math.floor((hours[weekday(date)] * 60 - (busy[date] ?? 0)) / BLOCK))

/** Spreads blocks evenly over the available days without exceeding any day's capacity. */
function spread(blocks: number, caps: number[]): number[] {
  const total = sum(caps)
  if (!total) return caps.map(() => 0)
  let cum = 0
  let used = 0
  const out = caps.map((c) => {
    cum += c
    const target = Math.round((blocks * cum) / total)
    const n = target - used
    used = target
    return n
  })
  // A lone 15-minute block isn't worth sitting down for, so merge it into the next day that has room.
  for (let i = 0; i < out.length - 1; i++)
    if (out[i] === 1 && out[i + 1] < caps[i + 1]) {
      out[i] = 0
      out[i + 1]++
    }
  return out
}

export interface ScheduleInput {
  areas: BlueprintArea[]
  /** Blocks still needed per area, in the same order as areas. */
  need: number[]
  weak: Set<string>
  from: string
  examDate: string
  hours: number[]
  busy: Busy
}

/** Builds daily tasks up to the day before the exam, keeping the final stretch for review. */
export function buildSchedule({ areas, need, weak, from, examDate, hours, busy }: ScheduleInput) {
  const span = Math.max(0, daysBetween(from, examDate))
  const days = Array.from({ length: span }, (_, i) => addDays(from, i))
  const caps = days.map((d) => dayBlocks(d, hours, busy))
  const wanted = sum(need)
  const total = Math.min(wanted, sum(caps))
  const fitted = total < wanted ? split(total, need) : need

  const reviewDays = span >= 56 ? 14 : span >= 21 ? 7 : Math.floor(span / 4)
  const cut = span - reviewDays
  const studyCap = sum(caps.slice(0, cut))
  const reviewBlocks = Math.min(total - studyCap > 0 ? Math.max(total - studyCap, Math.round(total * REVIEW_SHARE)) : Math.round(total * REVIEW_SHARE), sum(caps.slice(cut)))
  const review = split(reviewBlocks, fitted.map((n, i) => n * (weak.has(areas[i].id) ? 1 + WEAK_REVIEW_BOOST : 1)))
  // An area can't have more review than the time it has left; hand any excess to areas with room.
  let excess = 0
  review.forEach((n, i) => {
    if (n > fitted[i]) {
      excess += n - fitted[i]
      review[i] = fitted[i]
    }
  })
  for (let i = 0; excess > 0 && i < review.length; i++) {
    const room = Math.min(excess, fitted[i] - review[i])
    review[i] += room
    excess -= room
  }
  const study = fitted.map((n, i) => n - review[i])

  const tasks: DraftTask[] = []
  const fill = (kind: 'study' | 'review', amounts: number[], start: number, end: number) => {
    const left = [...amounts]
    let a = 0
    spread(sum(amounts), caps.slice(start, end)).forEach((n, i) => {
      while (n > 0) {
        while (left[a] === 0) a++
        const take = Math.min(n, left[a])
        tasks.push({ area_id: areas[a].id, kind, task_date: days[start + i], planned_minutes: take * BLOCK, done: false })
        left[a] -= take
        n -= take
      }
    })
  }
  fill('study', study, 0, cut)
  fill('review', review, cut, span)
  return { tasks, shortMinutes: (wanted - total) * BLOCK }
}

/** Earliest exam date (at least a week out) that is offered and leaves enough study time. */
export function suggestDate(
  need: number[], from: string, hours: number[], busy: Busy, isOffered: (date: string) => boolean,
): string | null {
  const wanted = sum(need)
  let cap = 0
  for (let i = 0; i < 1100; i++) {
    const date = addDays(from, i)
    if (i >= 7 && cap >= wanted && isOffered(date)) return date
    cap += dayBlocks(date, hours, busy)
  }
  return null
}
