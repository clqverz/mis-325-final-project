import { useEffect, useState } from 'react'
import type { Section } from './types'

/** Only the start time is stored, so the timer keeps counting through refreshes and closed tabs. */
export interface Timer { startedAt: number; section: Section; area_id: string; task_id: string | null }
const KEY = 'passplan.timer'

export const clearTimer = () => localStorage.removeItem(KEY)

function read(): Timer | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof t?.startedAt === 'number' ? t : null
  } catch {
    return null
  }
}

export function useTimer() {
  const [timer, setTimer] = useState(read)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!timer) return
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [timer])

  const seconds = timer ? Math.max(0, Math.floor((now - timer.startedAt) / 1000)) : 0
  return {
    timer,
    seconds,
    minutes: Math.min(1440, Math.max(1, Math.round(seconds / 60))),
    start: (t: Omit<Timer, 'startedAt'>) => {
      const next = { ...t, startedAt: Date.now() }
      localStorage.setItem(KEY, JSON.stringify(next))
      setNow(next.startedAt)
      setTimer(next)
    },
    clear: () => {
      clearTimer()
      setTimer(null)
    },
  }
}
