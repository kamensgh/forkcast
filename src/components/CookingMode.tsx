import { useEffect, useState } from 'react'
import { INGREDIENTS } from '../data/ingredients'
import { formatQty } from '../lib/shopping'
import { clock, findTimers } from '../lib/timers'
import type { Recipe } from '../types'

interface Running {
  id: number
  label: string
  step: number
  end: number
  done?: boolean
}

/** A gentle three-beep alarm, made in the browser so no sound file is needed. */
function beep() {
  try {
    const ctx = new AudioContext()
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.5)
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + i * 0.5 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.5 + 0.35)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.5)
      o.stop(ctx.currentTime + i * 0.5 + 0.4)
    }
    setTimeout(() => ctx.close(), 2000)
  } catch {
    /* no audio */
  }
  navigator.vibrate?.([300, 150, 300, 150, 300])
}

/** Keeps the screen on while cooking (where the phone allows it). */
function useWakeLock() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const get = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null
        if (!cancelled) setOn(!!lock)
      } catch {
        setOn(false)
      }
    }
    get()
    // The lock is dropped whenever the app goes to the background: take it again on return.
    const onVis = () => document.visibilityState === 'visible' && get()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      lock?.release().catch(() => {})
    }
  }, [])
  return on
}

/**
 * Full-screen, step-by-step cooking: big text, ingredients for this many people,
 * tap-to-start timers found in each step, and the screen kept awake.
 */
export function CookingMode({
  recipe,
  scale,
  people,
  onClose,
  onCooked,
}: {
  recipe: Recipe
  /** Multiplier on the recipe's quantities (people × portion size, × days for a big pot). */
  scale: number
  people: string
  onClose: () => void
  /** Called when they finish, so the pantry can be updated. */
  onCooked?: () => void
}) {
  const [step, setStep] = useState(-1) // -1 = ingredients
  const [timers, setTimers] = useState<Running[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [finished, setFinished] = useState(false)
  const awake = useWakeLock()
  const steps = recipe.steps.length ? recipe.steps : ['Cook and enjoy.']

  useEffect(() => {
    if (!timers.some((t) => !t.done)) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [timers])

  useEffect(() => {
    const due = timers.filter((t) => !t.done && t.end <= now)
    if (!due.length) return
    beep()
    if ('Notification' in window && Notification.permission === 'granted') {
      for (const t of due) new Notification(`⏰ ${recipe.name}`, { body: `${t.label} timer is done (step ${t.step + 1})`, icon: '/icons/icon-192.png' })
    }
    const t = setTimeout(() => setTimers((ts) => ts.map((x) => (due.some((d) => d.id === x.id) ? { ...x, done: true } : x))), 0)
    return () => clearTimeout(t)
  }, [now, timers, recipe.name])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((s) => Math.min(steps.length - 1, s + 1))
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(-1, s - 1))
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [steps.length])

  const start = (label: string, seconds: number) => {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {})
    setTimers((ts) => [...ts, { id: Date.now(), label, step, end: Date.now() + seconds * 1000 }])
    setNow(Date.now())
  }

  const main = recipe.ingredients.filter((ri) => INGREDIENTS[ri.id] && !INGREDIENTS[ri.id].staple)
  const staples = recipe.ingredients.filter((ri) => INGREDIENTS[ri.id]?.staple)
  const found = step >= 0 ? findTimers(steps[step]) : []

  return (
    <div className="cook-mode" role="dialog" aria-modal="true" aria-label={`Cooking ${recipe.name}`}>
      <header className="cook-top">
        <button className="icon-btn" onClick={onClose} aria-label="Leave cooking mode">
          ✕
        </button>
        <div className="cook-title">
          <strong>{recipe.name}</strong>
          <span className="fine">
            {people}
            {awake && ' · screen stays on'}
          </span>
        </div>
      </header>

      <div className="cook-progress" aria-hidden>
        {[-1, ...steps.map((_, i) => i)].map((i) => (
          <span key={i} className={i <= step ? 'on' : ''} />
        ))}
      </div>

      <main className="cook-body">
        {finished ? (
          <div className="cook-done">
            <div className="cook-emoji">{recipe.emoji}</div>
            <h2>Enjoy your {recipe.name.toLowerCase()}!</h2>
            {onCooked && <p className="fine">What you used has been taken off your pantry.</p>}
            <button className="btn btn-primary btn-lg" onClick={onClose}>
              Close
            </button>
          </div>
        ) : step === -1 ? (
          <>
            <div className="eyebrow">Get ready</div>
            <h2 className="cook-step-h">You'll need</h2>
            <ul className="cook-ings">
              {main.map((ri) => (
                <li key={ri.id}>
                  <span>{INGREDIENTS[ri.id].name}</span>
                  <strong>{formatQty(ri.qty * scale, INGREDIENTS[ri.id].unit)}</strong>
                </li>
              ))}
            </ul>
            {staples.length > 0 && <p className="fine">Plus {staples.map((s) => INGREDIENTS[s.id].name.toLowerCase()).join(', ')}.</p>}
          </>
        ) : (
          <>
            <div className="eyebrow">
              Step {step + 1} of {steps.length}
            </div>
            <p className="cook-step">{steps[step]}</p>
            {found.length > 0 && (
              <div className="cook-timer-btns">
                {found.map((t) => (
                  <button key={t.label} className="btn btn-secondary btn-lg" onClick={() => start(t.label, t.seconds)}>
                    ⏱ Start {t.label} timer
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {timers.length > 0 && (
        <div className="cook-timers" aria-live="polite">
          {timers.map((t) => {
            const left = (t.end - now) / 1000
            return (
              <div key={t.id} className={`cook-timer${t.done ? ' ringing' : ''}`}>
                <span>{t.done ? '⏰ Done!' : clock(left)}</span>
                <span className="fine">
                  {t.label} · step {t.step + 1}
                </span>
                <button className="icon-btn" aria-label="Clear timer" onClick={() => setTimers((ts) => ts.filter((x) => x.id !== t.id))}>
                  ✕
                </button>
              </div>
            )
          })}
        </div>
      )}

      {!finished && (
        <footer className="cook-nav">
          <button className="btn btn-ghost btn-lg" disabled={step === -1} onClick={() => setStep(step - 1)}>
            ‹ Back
          </button>
          {step < steps.length - 1 ? (
            <button className="btn btn-primary btn-lg" onClick={() => setStep(step + 1)}>
              {step === -1 ? 'Start cooking' : 'Next'} ›
            </button>
          ) : (
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                onCooked?.()
                setFinished(true)
              }}
            >
              ✓ Done
            </button>
          )}
        </footer>
      )}
    </div>
  )
}
