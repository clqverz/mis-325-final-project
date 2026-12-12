import { describe, expect, it } from 'vitest'
import raw from '../data/reference.json'
import { creditWindow, latestSafeDate, sectionRisk } from './creditWindow'
import { addDays, addMonths, weekday, weekStart } from './dates'
import { examDateProblem, expectedRelease } from './examDates'
import { busyMinutes, isActive, pace, remainingNeed, streak, weakAreas } from './progress'
import { areaTargets, BLOCK, buildSchedule, midWeight, split, suggestDate } from './schedule'
import type { ExamAttempt, PlanTask, Reference, Section, SectionPlan, StudySession } from './types'

const ref = raw as Reference
const areasOf = (s: Section) => ref.blueprint_areas.filter((a) => a.section === s)
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const none = new Set<string>()
const hours = [4, 2, 2, 0, 2, 0, 5] // 15 h/week, Wednesday and Friday off

const session = (o: Partial<StudySession>): StudySession => ({ id: Math.random().toString(), section: 'FAR', area_id: 'FAR-1', session_date: '2026-12-11', minutes: 60, score: null, task_id: null, ...o })
const pass = (section: Section, release_date: string, score = 80): ExamAttempt => ({ id: section + release_date, section, exam_date: addDays(release_date, -14), score, release_date })
const plan: SectionPlan = { id: 'p', section: 'FAR', exam_date: '2027-03-15', total_hours: 140, start_date: '2026-12-01', baseline_date: '2026-12-01', is_retake: false }

describe('dates', () => {
  it('handles month ends, leap years and week starts', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2028-02-29', 36)).toBe('2031-02-28')
    expect(addMonths('2027-01-12', 30)).toBe('2029-07-12')
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // Sunday belongs to the week before
  })
})

describe('reference data', () => {
  it.each(['AUD', 'FAR', 'REG', 'BAR', 'ISC', 'TCP'] as Section[])('%s weights total 100%%', (s) => {
    expect(sum(areasOf(s).map(midWeight))).toBe(100)
  })
})

describe('schedule', () => {
  const build = (examDate: string, totalHours = 140, busy = {}, weak = none) =>
    buildSchedule({ areas: areasOf('FAR'), need: areaTargets(totalHours, areasOf('FAR'), weak, false), weak, from: '2026-12-11', examDate, hours, busy })

  it('splits without losing blocks', () => {
    expect(split(10, [1, 1, 1])).toEqual([4, 3, 3])
    expect(sum(split(561, [35, 35, 30]))).toBe(561)
  })

  it('schedules every hour, in proportion, within availability', () => {
    const { tasks, shortMinutes } = build('2027-03-15')
    expect(shortMinutes).toBe(0)
    expect(sum(tasks.map((t) => t.planned_minutes))).toBe(140 * 60)
    const far1 = sum(tasks.filter((t) => t.area_id === 'FAR-1').map((t) => t.planned_minutes))
    expect(far1 / (140 * 60)).toBeCloseTo(0.35, 2)
    const byDay: Record<string, number> = {}
    for (const t of tasks) byDay[t.task_date] = (byDay[t.task_date] ?? 0) + t.planned_minutes
    for (const [d, m] of Object.entries(byDay)) expect(m).toBeLessThanOrEqual(hours[weekday(d)] * 60)
    expect(tasks.every((t) => t.task_date >= '2026-12-11' && t.task_date < '2027-03-15')).toBe(true)
  })

  it('keeps the last two weeks for review', () => {
    const { tasks } = build('2027-03-15')
    expect(tasks.filter((t) => t.task_date >= '2027-03-01').every((t) => t.kind === 'review')).toBe(true)
    expect(tasks.filter((t) => t.task_date < '2027-03-01').every((t) => t.kind === 'study')).toBe(true)
  })

  it('reports a shortfall when the date is too soon and suggests one that works', () => {
    const { tasks, shortMinutes } = build('2027-01-08')
    expect(shortMinutes).toBeGreaterThan(0)
    expect(sum(tasks.map((t) => t.planned_minutes)) + shortMinutes).toBe(140 * 60)
    const need = areaTargets(140, areasOf('FAR'), none, false)
    const date = suggestDate(need, '2026-12-11', hours, {}, (d) => !examDateProblem('FAR', d, ref))!
    expect(build(date).shortMinutes).toBe(0)
    expect(build(addDays(date, -7)).shortMinutes).toBeGreaterThan(0)
  })

  it('works across many dates and totals', () => {
    for (let d = 0; d < 200; d += 3)
      for (const h of [1, 20, 77, 140]) {
        const { tasks, shortMinutes } = build(addDays('2026-12-11', d), h)
        expect(sum(tasks.map((t) => t.planned_minutes)) + shortMinutes).toBe(h * 60)
        expect(tasks.every((t) => t.planned_minutes > 0)).toBe(true)
      }
  })

  it('does not double-book time used by another plan', () => {
    const { tasks } = build('2027-04-15', 140, { '2026-12-12': 300 })
    expect(tasks.some((t) => t.task_date === '2026-12-12')).toBe(false)
  })

  it('gives weak areas more review time', () => {
    const review = (weak: Set<string>) => sum(build('2027-04-15', 140, {}, weak).tasks.filter((t) => t.kind === 'review' && t.area_id === 'FAR-3').map((t) => t.planned_minutes))
    expect(review(new Set(['FAR-3']))).toBeGreaterThan(review(none) * 1.1)
  })

  it('suggests nothing when there is no availability', () => {
    expect(suggestDate([10], '2026-12-11', [0, 0, 0, 0, 0, 0, 0], {}, () => true)).toBeNull()
  })
})

describe('progress', () => {
  const task = (o: Partial<PlanTask>): PlanTask => ({ id: Math.random().toString(), plan_id: 'p', area_id: 'FAR-1', kind: 'study', task_date: '2026-12-05', planned_minutes: 120, done: false, ...o })

  it('flags falling more than 20% behind, and clears after a rebalance', () => {
    const tasks = [task({}), task({ task_date: '2026-12-08' }), task({ task_date: '2026-12-11' })]
    expect(pace(plan, tasks, [session({ minutes: 100 })], '2026-12-11')).toEqual({ planned: 240, actual: 100, behind: true })
    expect(pace(plan, tasks, [session({ minutes: 200 })], '2026-12-11').behind).toBe(false)
    expect(pace({ ...plan, baseline_date: '2026-12-11' }, tasks, [], '2026-12-11').behind).toBe(false)
  })

  it('subtracts logged time from what is still needed', () => {
    const full = remainingNeed(plan, areasOf('FAR'), [], none)
    const after = remainingNeed(plan, areasOf('FAR'), [session({ minutes: 90 })], none)
    expect(sum(full) - sum(after)).toBe(90 / BLOCK)
    expect(remainingNeed(plan, areasOf('FAR'), [session({ minutes: 99999 })], none)[0]).toBe(0)
  })

  it('counts other plans and today as busy', () => {
    const other = { ...plan, id: 'q', section: 'AUD' as Section }
    const busy = busyMinutes('FAR', [plan, other], [task({ plan_id: 'q', task_date: '2026-12-12' }), task({ task_date: '2026-12-12' })], [session({ minutes: 45 })], '2026-12-11')
    expect(busy).toEqual({ '2026-12-12': 120, '2026-12-11': 45 })
  })

  it('finds weak areas only with two or more scores', () => {
    const xs = [session({ score: 60 }), session({ score: 70 }), session({ area_id: 'FAR-2', score: 40 }), session({ area_id: 'FAR-3', score: 75 }), session({ area_id: 'FAR-3', score: 75 })]
    expect(weakAreas(xs)).toEqual([{ area_id: 'FAR-1', average: 65, count: 2 }])
  })

  it('keeps a streak alive until the day is over', () => {
    const xs = ['2026-12-10', '2026-12-09', '2026-12-07'].map((session_date) => session({ session_date }))
    expect(streak(xs, '2026-12-11')).toBe(2)
    expect(streak([...xs, session({})], '2026-12-11')).toBe(3)
    expect(streak(xs, '2026-12-12')).toBe(0)
  })

  it('retires a plan once its exam is recorded', () => {
    expect(isActive(plan, [], '2026-12-11')).toBe(true)
    expect(isActive(plan, [pass('FAR', '2027-01-12')], '2026-12-11')).toBe(false)
    expect(isActive(plan, [pass('FAR', '2026-06-01', 60)], '2026-12-11')).toBe(true)
  })
})

describe('exam dates', () => {
  it('rejects Discipline dates outside a window and the July 2027 pause', () => {
    expect(examDateProblem('TCP', '2027-01-15', ref)).toBeNull()
    expect(examDateProblem('TCP', '2027-02-15', ref)).toContain('Apr 1, 2027')
    expect(examDateProblem('FAR', '2027-07-05', ref)).toContain('Jul 12, 2027')
    expect(examDateProblem('FAR', '2027-12-20', ref)).not.toBeNull()
    expect(examDateProblem('FAR', '2030-01-01', ref)).toContain('published')
  })
  it('looks up target score releases', () => {
    expect(expectedRelease('FAR', '2027-01-24', ref)).toBe('2027-02-23')
    expect(expectedRelease('FAR', '2027-08-01', ref)).toBe('2027-10-19')
    expect(expectedRelease('BAR', '2027-04-30', ref)).toBe('2027-06-09')
  })
})

describe('credit window', () => {
  it('runs 36 or 30 months from the first passing score release', () => {
    const a = [pass('AUD', '2026-08-07'), pass('FAR', '2026-06-01', 70)]
    expect(creditWindow(a, 36, '2026-12-11')).toMatchObject({ start: '2026-08-07', deadline: '2029-08-07', complete: false })
    expect(creditWindow(a, 30, '2026-12-11').deadline).toBe('2029-02-07')
    expect(creditWindow([], 30, '2026-12-11').start).toBeNull()
  })

  it('ignores scores that are not released yet', () => {
    expect(creditWindow([pass('AUD', '2027-01-12')], 36, '2026-12-11').start).toBeNull()
  })

  it('expires the oldest pass and restarts from the next', () => {
    const a = [pass('AUD', '2024-01-10'), pass('FAR', '2025-06-10')]
    expect(creditWindow(a, 30, '2026-07-10').expired).toHaveLength(0) // last day still counts
    const w = creditWindow(a, 30, '2026-12-11')
    expect(w.expired.map((x) => x.section)).toEqual(['AUD'])
    expect(w.deadline).toBe('2027-12-10')
  })

  it('stays complete forever once four sections land in one window', () => {
    const a = [pass('AUD', '2022-01-10'), pass('FAR', '2022-06-10'), pass('REG', '2023-01-10'), pass('TCP', '2024-07-10')]
    expect(creditWindow(a, 30, '2026-12-11').complete).toBe(true)
    a[3] = pass('TCP', '2024-07-11')
    const late = creditWindow(a, 30, '2024-07-11')
    expect(late.complete).toBe(false)
    expect(late.expired.map((x) => x.section)).toEqual(['AUD'])
  })

  it('rates sections by when the score arrives, not the exam day', () => {
    const w = creditWindow([pass('AUD', '2025-04-15')], 30, '2026-12-11') // closes 2027-10-15
    expect(sectionRisk('FAR', '2027-03-01', w, '2026-12-11', ref)?.risk).toBe('green')
    expect(sectionRisk('TCP', '2027-08-01', w, '2026-12-11', ref)?.risk).toBe('yellow')
    expect(sectionRisk('FAR', '2027-08-01', w, '2026-12-11', ref)?.risk).toBe('red') // score comes Oct 19
    expect(latestSafeDate('FAR', w.deadline!, '2026-12-11', ref)).toBe('2027-06-30')
    expect(sectionRisk('REG', null, w, '2026-12-11', ref)).toBeNull() // plenty of time left
    expect(sectionRisk('REG', null, w, '2027-05-15', ref)?.risk).toBe('yellow') // last safe date is Jun 30
    const closing = creditWindow([pass('AUD', '2024-06-20')], 30, '2026-12-11') // closes 2026-12-20
    expect(sectionRisk('TCP', null, closing, '2026-12-11', ref)?.risk).toBe('red')
  })
})
