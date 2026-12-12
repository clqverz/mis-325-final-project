// Writes one AI study tip per user per week. The Anthropic key stays on the server.
// Only topic names, minutes and scores are sent to the model: no name, email or state.
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { addDays, daysBetween, weekStart } from '../../../lib/dates'
import type { BlueprintArea, SectionPlan, StudySession } from '../../../lib/types'

export const maxDuration = 60

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return Response.json({ tip: null })

  const authorization = request.headers.get('authorization') ?? ''
  // Every query runs as the signed-in user, so row-level security applies here too.
  const db = createClient(url, key, { global: { headers: { authorization } }, auth: { persistSession: false } })
  const { data: auth } = await db.auth.getUser(authorization.replace('Bearer ', ''))
  if (!auth.user) return Response.json({ error: 'Sign in first' }, { status: 401 })

  try {
    const today = new Date().toISOString().slice(0, 10)
    const week_start = weekStart(today)
    const saved = await db.from('weekly_tips').select('tip').eq('week_start', week_start).maybeSingle()
    if (saved.error) throw saved.error
    if (saved.data) return Response.json({ tip: saved.data.tip })
    if (!process.env.ANTHROPIC_API_KEY) return Response.json({ tip: null })

    const [sessions, plans, areas] = await Promise.all([
      db.from('study_sessions').select('area_id, minutes, score').gte('session_date', addDays(today, -28)).returns<StudySession[]>(),
      db.from('section_plans').select('section, exam_date').gte('exam_date', today).returns<SectionPlan[]>(),
      db.from('blueprint_areas').select('id, section, name').returns<BlueprintArea[]>(),
    ])
    const failed = sessions.error ?? plans.error ?? areas.error
    if (failed) throw failed
    if (!sessions.data?.length) return Response.json({ tip: null })

    const topics = (areas.data ?? []).flatMap((a) => {
      const mine = sessions.data!.filter((s) => s.area_id === a.id)
      if (!mine.length) return []
      const scores = mine.flatMap((s) => (s.score === null ? [] : [s.score]))
      return [{
        section: a.section,
        topic: a.name,
        minutes: mine.reduce((n, s) => n + s.minutes, 0),
        average_score: scores.length ? Math.round(scores.reduce((n, s) => n + s, 0) / scores.length) : null,
      }]
    })
    const exams = (plans.data ?? []).map((p) => ({ section: p.section, days_left: daysBetween(today, p.exam_date) }))

    const response = await new Anthropic({ timeout: 25_000, maxRetries: 1 }).beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000, // includes thinking; also caps the cost of each tip
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system:
        'You write one weekly study tip for a CPA exam candidate, based on their last four weeks of study data. ' +
        'Pick the single most useful thing to do this week and name the topic. Scores are practice-question percentages; ' +
        '75 or higher is on track. Write two sentences at most, in plain text, addressed to "you". ' +
        'Suggest a study technique, not accounting or tax facts, and never predict whether they will pass.',
      messages: [{ role: 'user', content: JSON.stringify({ upcoming_exams: exams, last_four_weeks: topics }) }],
    })
    const tip = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim()
    if (response.stop_reason !== 'end_turn' || !tip) throw new Error(`No tip written (${response.stop_reason})`)

    const { error } = await db.from('weekly_tips').insert({ week_start, tip })
    if (error) console.error('Tip could not be saved:', error.message)
    return Response.json({ tip })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error('ANTHROPIC_API_KEY is invalid')
    else if (e instanceof Anthropic.RateLimitError) console.error('Anthropic rate limit reached')
    else if (e instanceof Anthropic.APIError) console.error(`Anthropic error ${e.status}: ${e.message}`)
    else console.error(e)
    return Response.json({ error: 'Tip unavailable' }, { status: 502 })
  }
}
