import { useState } from 'react'
import type { Preferences } from '../types'
import { PlanWizard } from './PlanWizard'

/** First run: a short welcome, then the same questions as making any plan, ending with the days to plan. */
export function Onboarding({ initial, onDone, busy }: { initial: Preferences; onDone: (p: Preferences, dates: string[]) => void; busy?: boolean }) {
  const [started, setStarted] = useState(false)

  if (!started) {
    return (
      <div className="onboard onboard-hero">
        <div className="hero-art" aria-hidden>
          🥕🍋🧄
          <br />
          🍅🥦🧅
        </div>
        <h1 className="brand-xl">forkcast</h1>
        <p className="lede">What's for dinner, sorted. Personal meal plans and a ready-made shopping list in seconds, built around your budget, your diet and what's already in your cupboards.</p>
        <button className="btn btn-primary btn-lg" onClick={() => setStarted(true)}>
          Build my plan
        </button>
        <p className="fine">Takes about a minute. Everything stays on this device.</p>
      </div>
    )
  }
  return <PlanWizard initial={initial} onDone={onDone} onCancel={() => setStarted(false)} busy={busy} />
}
