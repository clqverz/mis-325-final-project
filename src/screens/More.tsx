import { useState } from 'react'
import { JourneyFields, TimeFields, type ProfileDraft } from '../components/ProfileFields'
import { SessionForm } from '../components/SessionForm'
import { Form, Notice, useSave } from '../components/ui'
import { useData } from '../lib/data'
import { fmtDate, fmtMinutes } from '../lib/dates'
import { supabase } from '../lib/store'
import { clearTimer } from '../lib/timer'
import type { StudySession } from '../lib/types'

export function More() {
  const d = useData()
  const { id: _, ...initial } = d.profile!
  const [profile, setProfile] = useState<ProfileDraft>(initial)
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState<StudySession | null>(null)
  const [shown, setShown] = useState(10)
  const save = useSave()
  const del = useSave()
  const history = [...d.sessions].sort((a, b) => b.session_date.localeCompare(a.session_date))
  const change = (p: ProfileDraft) => { setProfile(p); setSaved(false) }

  return (
    <>
      <h1 className="mb-4 text-2xl">More</h1>
      <div className="space-y-4">
        <section className="card">
          <h2 className="text-lg">Weak areas</h2>
          {d.weak.length ? (
            <ul className="mt-2 space-y-2">
              {d.weak.map((w) => <li key={w.area_id} className="flex justify-between gap-4"><span>{w.area_id.slice(0, 3)}: {d.areaName(w.area_id)}</span><strong className="tabular-nums">{Math.round(w.average)}%</strong></li>)}
            </ul>
          ) : <p className="mt-1 text-soft">None so far. A topic shows up here when its practice scores average under 75% over two or more sessions.</p>}
        </section>

        <section className="card">
          <h2 className="text-lg">Study history</h2>
          {!history.length && <p className="mt-1 text-soft">Sessions you log will appear here.</p>}
          <ul className="divide-y divide-line">
            {history.slice(0, shown).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block font-semibold">{s.section}: {d.areaName(s.area_id)}</span>
                  <span className="text-sm text-soft">{fmtDate(s.session_date)}, {fmtMinutes(s.minutes)}{s.score !== null && `, scored ${s.score}%`}</span>
                </span>
                <span className="shrink-0">
                  <button className="min-h-11 px-2 font-semibold text-brand" aria-label={`Edit session on ${fmtDate(s.session_date)}`} onClick={() => setEditing(s)}>Edit</button>
                  <button className="min-h-11 px-2 font-semibold text-red" aria-label={`Delete session on ${fmtDate(s.session_date)}`} disabled={del.busy} onClick={() => { if (confirm('Delete this study session?')) void del.run(() => d.deleteSession(s)) }}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
          {history.length > shown && <button className="btn-quiet mt-2" onClick={() => setShown(shown + 20)}>Show more</button>}
          {del.error && <p className="text-sm text-red">{del.error}</p>}
        </section>

        <section className="card">
          <h2 className="mb-3 text-lg">Profile</h2>
          <Form onSubmit={async () => setSaved(await save.run(() => d.saveProfile(profile)))}>
            <JourneyFields value={profile} onChange={change} />
            <TimeFields value={profile} onChange={change} />
            {save.error && <Notice tone="red">{save.error}</Notice>}
            {saved && <Notice tone="green">Profile saved. If your plan no longer fits your hours, Today will offer a new schedule.</Notice>}
            <button className="btn-primary w-full" disabled={save.busy}>Save profile</button>
          </Form>
        </section>

        {supabase && <button className="btn bg-white" onClick={() => { clearTimer(); void supabase!.auth.signOut() }}>Sign out</button>}
        <p className="text-sm text-soft">Exam dates, topic weights and state rules come from published sources and can change. Always confirm with AICPA, NASBA and your state board.</p>
      </div>
      {editing && <SessionForm draft={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
