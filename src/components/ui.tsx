import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Risk } from '../lib/creditWindow'

const TONES = {
  green: 'bg-green-tint text-green',
  yellow: 'bg-yellow-tint text-yellow',
  red: 'bg-red-tint text-red',
  neutral: 'bg-ground text-soft',
}
export type Tone = keyof typeof TONES
export const RISK_WORD: Record<Risk, string> = { green: 'On track', yellow: 'Tight', red: 'At risk' }

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={`inline-block shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${TONES[tone]}`}>{children}</span>
)

export const Notice = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <div className={`rounded-xl px-4 py-3 text-sm ${TONES[tone]}`}>{children}</div>
)

export const Bar = ({ value, max, label }: { value: number; max: number; label: string }) => {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-line">
      <div className="bar h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-5 text-ink sm:m-auto sm:max-w-lg sm:rounded-3xl sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-xl">{title}</h2>
        <button type="button" className="min-h-11 px-2 font-semibold text-soft" onClick={onClose}>Close</button>
      </div>
      {children}
    </dialog>
  )
}

/** Runs an async save once at a time and surfaces any failure. */
export function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return false
    setBusy(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      console.error(e)
      setError("That didn't save. Check your connection and try again.")
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>
      {children}
    </form>
  )
}
