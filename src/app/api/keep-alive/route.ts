// Vercel calls this daily (see vercel.json) so the free Supabase project isn't paused for inactivity.
// It reads one row of public exam dates and returns no user data.
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return Response.json({ ok: false }, { status: 503 })
  const { error } = await createClient(url, key).from('exam_windows').select('id').limit(1).single()
  if (error) console.error('Keep-alive failed:', error.message)
  return Response.json({ ok: !error }, { status: error ? 502 : 200 })
}
