'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { DataProvider, useDataStatus } from '../lib/data'
import { isPreview, supabase } from '../lib/store'
import { Login } from '../screens/Login'
import { Onboarding } from '../screens/Onboarding'
import { Footer } from './Footer'

const Message = ({ children }: { children: ReactNode }) => (
  <>
    <main className="mx-auto max-w-md px-4 py-16 text-center">{children}</main>
    <Footer />
  </>
)

const TABS = [['/', 'Today'], ['/plan', 'Plan'], ['/roadmap', 'Roadmap'], ['/more', 'More']] as const

function Shell({ children }: { children: ReactNode }) {
  const d = useDataStatus()
  const path = usePathname()
  const [onboarding, setOnboarding] = useState(false)
  const noProfile = d.status === 'ready' && !d.profile
  useEffect(() => { if (noProfile) setOnboarding(true) }, [noProfile])

  if (d.status === 'loading') return <Message>Loading your plan…</Message>
  if (d.status === 'error') return <Message><p className="mb-4">{d.error}</p><button className="btn-primary" onClick={d.load}>Try again</button></Message>
  if (onboarding || noProfile) return <><Onboarding onDone={() => setOnboarding(false)} /><Footer /></>

  return (
    <div className="md:flex md:min-h-dvh">
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-4">
        <p className="hidden px-3 pb-4 text-xl font-bold text-brand md:block">PassPlan</p>
        {TABS.map(([to, label]) => {
          const active = path === to
          return (
            <Link key={to} href={to} aria-current={active ? 'page' : undefined} className={`flex min-h-14 flex-1 items-center justify-center font-semibold md:min-h-11 md:flex-none md:justify-start md:rounded-xl md:px-3 ${active ? 'border-t-4 border-brand text-brand md:border-t-0 md:bg-brand-tint' : 'border-t-4 border-transparent text-soft md:border-t-0'}`}>
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-6 pb-16 md:px-8 md:pb-0">
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null | undefined>(supabase ? undefined : 'preview')
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase && !isPreview) return <Message>PassPlan isn't connected to its database yet. Add the Supabase settings and deploy again.</Message>
  if (userId === undefined) return <Message>Loading…</Message>
  if (userId === null) return <><Login db={supabase!} /><Footer /></>
  // The key gives each account a clean slate when someone else signs in.
  return <DataProvider key={userId}><Shell>{children}</Shell></DataProvider>
}
