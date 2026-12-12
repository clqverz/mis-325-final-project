import { useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { weekStart } from '../lib/dates'
import { store } from '../lib/store'

// One request per page load, so a failing service isn't called over and over.
let requested = false

export function TipCard() {
  const d = useData()
  const saved = d.tips.filter((t) => t.week_start >= weekStart(d.today)).sort((a, b) => b.week_start.localeCompare(a.week_start))[0]?.tip
  const [fresh, setFresh] = useState<string | null>(null)
  const hasSessions = d.sessions.length > 0

  useEffect(() => {
    if (saved || requested || !hasSessions) return
    requested = true
    store.requestTip().then(setFresh).catch((e) => console.warn('AI tip unavailable, showing a built-in one', e))
  }, [saved, hasSessions])

  const ai = saved ?? fresh
  const weakest = d.weak[0]
  const builtIn = weakest
    ? `Start your next session with ${d.areaName(weakest.area_id)}. Your practice average there is ${Math.round(weakest.average)}%, so a short set of missed questions will pay off most.`
    : 'End each session with ten practice questions and log the score. Two scores per topic are enough to spot weak areas.'

  return (
    <section className="card">
      <h2 className="text-base">Tip for this week</h2>
      <p className="mt-1">{ai ?? builtIn}</p>
      {ai && <p className="mt-2 text-sm text-soft">Written by AI from your study log.</p>}
    </section>
  )
}
