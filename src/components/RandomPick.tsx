import { useEffect, useRef, useState } from 'react'
import { portionKcal } from '../lib/portion'
import type { Preferences, Recipe } from '../types'
import { DishImage } from './DishImage'

/** "Can't decide what to eat?": draws one dish at random from `pool`, with a quick shuffle. */
export function RandomPick({ pool, prefs, onOpen, hint }: { pool: Recipe[]; prefs: Preferences; onOpen: (id: string) => void; hint: string }) {
  const [pick, setPick] = useState<string | null>(null)
  const [rolling, setRolling] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearInterval(timer.current), [])
  const picked = pool.find((r) => r.id === pick) ?? null

  const roll = () => {
    if (!pool.length) return
    const others = pool.length > 1 ? pool.filter((r) => r.id !== pick) : pool
    const final = others[Math.floor(Math.random() * others.length)]
    window.clearInterval(timer.current)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPick(final.id)
      return
    }
    // A quick shuffle through a few dishes before landing, so it feels like a draw.
    let ticks = 0
    setRolling(true)
    timer.current = window.setInterval(() => {
      ticks++
      if (ticks >= 9) {
        window.clearInterval(timer.current)
        setPick(final.id)
        setRolling(false)
      } else {
        setPick(pool[Math.floor(Math.random() * pool.length)].id)
      }
    }, 70)
  }

  return (
    <section className={`card pick${picked ? ' pick-on' : ''}`} aria-live="polite">
      {picked ? (
        <>
          <DishImage recipe={picked} className={`pick-emoji${rolling ? ' pick-rolling' : ''}`} />
          <div className="pick-body">
            <div className="eyebrow">{rolling ? 'Picking…' : `Random pick · ${picked.meal}`}</div>
            <strong className="pick-name">{picked.name}</strong>
            <span className="fine">
              {portionKcal(picked, prefs)} kcal · {picked.minutes} min · {picked.cuisine}
            </span>
            <div className="pick-actions">
              <button className="btn btn-primary" disabled={rolling} onClick={() => onOpen(picked.id)}>
                See recipe
              </button>
              <button className="btn btn-secondary" disabled={rolling} onClick={roll}>
                🎲 Pick again
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <span className="pick-emoji">🎲</span>
          <div className="pick-body">
            <strong className="pick-name">Can't decide what to eat?</strong>
            <span className="fine">{hint}</span>
            <div className="pick-actions">
              <button className="btn btn-primary" disabled={!pool.length} onClick={roll}>
                🎲 Pick for me
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
