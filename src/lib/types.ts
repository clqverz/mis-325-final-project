export type Section = 'AUD' | 'FAR' | 'REG' | 'BAR' | 'ISC' | 'TCP'
export type Discipline = 'BAR' | 'ISC' | 'TCP'
export const CORE: Section[] = ['AUD', 'FAR', 'REG']
export const DISCIPLINES: Discipline[] = ['BAR', 'ISC', 'TCP']
export const isCore = (s: Section) => CORE.includes(s)
export const PASSING_SCORE = 75

export const SECTION_NAMES: Record<Section, string> = {
  AUD: 'Auditing and Attestation',
  FAR: 'Financial Accounting and Reporting',
  REG: 'Taxation and Regulation',
  BAR: 'Business Analysis and Reporting',
  ISC: 'Information Systems and Controls',
  TCP: 'Tax Compliance and Planning',
}

/** Editable starting points for total study hours. These are planning defaults, not official figures. */
export const DEFAULT_HOURS: Record<Section, number> = { AUD: 110, FAR: 140, REG: 110, BAR: 110, ISC: 90, TCP: 90 }

/** All dates are 'YYYY-MM-DD' strings. */
export interface Profile {
  id: string
  state: string
  discipline: Discipline
  review_course: string
  window_months: number
  /** Study hours for each weekday, Sunday first. */
  hours: number[]
}
export interface SectionPlan {
  id: string
  section: Section
  exam_date: string
  total_hours: number
  /** Study logged on or after this date counts toward the plan. */
  start_date: string
  /** Progress is judged from this date; it moves forward on each rebalance. */
  baseline_date: string
  is_retake: boolean
}
export interface PlanTask {
  id: string
  plan_id: string
  area_id: string
  kind: 'study' | 'review'
  task_date: string
  planned_minutes: number
  done: boolean
}
export interface StudySession {
  id: string
  section: Section
  area_id: string
  session_date: string
  minutes: number
  score: number | null
  task_id: string | null
}
export interface ExamAttempt {
  id: string
  section: Section
  exam_date: string
  score: number | null
  release_date: string | null
}
export interface WeeklyTip { id: string; week_start: string; tip: string }

export interface BlueprintArea { id: string; section: Section; sort: number; name: string; weight_min: number; weight_max: number }
export interface StateRule { id: string; window_months: number; source_url: string }
export interface ExamWindow { id: string; exam_group: 'core' | 'discipline'; starts_on: string; ends_on: string; target_release: string | null }
export interface ScoreRelease { id: string; received_by: string; target_release: string }
export interface Reference {
  blueprint_areas: BlueprintArea[]
  state_rules: StateRule[]
  exam_windows: ExamWindow[]
  score_releases: ScoreRelease[]
}
