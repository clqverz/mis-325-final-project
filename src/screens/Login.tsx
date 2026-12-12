import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { Field, Form, Notice } from '../components/ui'

export function Login({ db }: { db: SupabaseClient }) {
  const [mode, setMode] = useState<'in' | 'up'>('up')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ tone: 'red' | 'green'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setMessage(null)
    const { data, error } = mode === 'in'
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
    setBusy(false)
    if (error) setMessage({ tone: 'red', text: error.message })
    else if (!data.session) setMessage({ tone: 'green', text: 'Check your email for a link to confirm your account, then sign in.' })
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-4xl text-brand">PassPlan</h1>
      <p className="mt-2 mb-6 text-lg">Plan all four CPA exam sections, know what to study today, and pass before your credit window closes.</p>
      <div className="card">
        <h2 className="mb-4 text-xl">{mode === 'in' ? 'Sign in' : 'Create your account'}</h2>
        <Form onSubmit={submit}>
          <Field label="Email">{(id) => <input id={id} type="email" autoComplete="email" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Field label="Password" hint={mode === 'up' ? 'At least 8 characters' : undefined}>
            {(id) => <input id={id} type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} className="input" required minLength={mode === 'up' ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          {message && <div role="status"><Notice tone={message.tone}>{message.text}</Notice></div>}
          <button className="btn-primary w-full" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
        </Form>
        <button className="btn mt-2 w-full text-brand" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMessage(null) }}>
          {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </div>
    </main>
  )
}
