import { useState } from 'react'
import { addDays, fromIso, localIso, MAX_PLAN_DAYS, mondayOf } from '../lib/savedPlans'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/**
 * Calendar for picking the days a plan covers: any days from today on (never the past),
 * plus quick picks for the usual weeks. `taken` marks days another plan already covers.
 */
export function DaysPicker({ dates, onChange, taken = new Set<string>() }: { dates: string[]; onChange: (dates: string[]) => void; taken?: Set<string> }) {
  const [now] = useState(() => new Date())
  const today = localIso(now)
  const [month, setMonth] = useState(() => {
    const first = dates[0] ? fromIso(dates[0]) : now
    return new Date(first.getFullYear(), first.getMonth(), 1, 12)
  })
  const picked = new Set(dates)
  const full = dates.length >= MAX_PLAN_DAYS
  const set = (next: Iterable<string>) => onChange([...new Set(next)].sort().slice(0, MAX_PLAN_DAYS))
  const toggle = (iso: string) => {
    if (picked.has(iso)) set(dates.filter((d) => d !== iso))
    else if (!full) set([...dates, iso])
  }
  const run = (from: Date, n: number) => Array.from({ length: n }, (_, i) => localIso(addDays(from, i)))
  const nextMonday = addDays(mondayOf(now), 7)
  const quick = [
    { label: 'Next 7 days', dates: run(now, 7) },
    { label: 'Rest of this week', dates: run(now, 7 - ((now.getDay() + 6) % 7)) },
    { label: 'Next week', dates: run(nextMonday, 7) },
    { label: 'Weekdays next week', dates: run(nextMonday, 5) },
  ]
  const same = (a: string[]) => a.length === dates.length && a.every((d) => picked.has(d))

  // The month grid starts on Monday.
  const first = new Date(month)
  const lead = (first.getDay() + 6) % 7
  const inMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: inMonth }, (_, i) => localIso(new Date(month.getFullYear(), month.getMonth(), i + 1, 12)))]
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12)
  const canBack = month > thisMonth
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12))
  const anyTaken = dates.some((d) => taken.has(d))

  return (
    <div className="days-picker">
      <div className="chips">
        {quick.map((q) => (
          <button key={q.label} type="button" className={`chip${same(q.dates) ? ' chip-on' : ''}`} onClick={() => set(q.dates)} aria-pressed={same(q.dates)}>
            {q.label}
          </button>
        ))}
      </div>

      <div className="cal" role="group" aria-label="Pick the days to plan">
        <div className="cal-head">
          <button type="button" className="icon-btn" onClick={() => shift(-1)} disabled={!canBack} aria-label="Previous month">
            ‹
          </button>
          <strong>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
          <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
            ›
          </button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="cal-dow" aria-hidden>
              {w}
            </span>
          ))}
          {cells.map((iso, i) => {
            if (!iso) return <span key={`x${i}`} />
            const past = iso < today
            const on = picked.has(iso)
            const d = fromIso(iso)
            return (
              <button
                key={iso}
                type="button"
                className={`cal-day${on ? ' on' : ''}${iso === today ? ' today' : ''}${taken.has(iso) ? ' taken' : ''}`}
                disabled={past || (!on && full)}
                aria-pressed={on}
                aria-label={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${taken.has(iso) ? ', already in a plan' : ''}`}
                onClick={() => toggle(iso)}
              >
                {d.getDate()}
              </button>
            )
          })}
        </div>
      </div>

      <div className="cal-summary">
        {dates.length ? (
          <>
            <strong>
              {dates.length} {dates.length === 1 ? 'day' : 'days'}
            </strong>{' '}
            · {dates.map((d) => fromIso(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })).join(', ')}
            <button type="button" className="link" onClick={() => set([])}>
              Clear
            </button>
          </>
        ) : (
          'Tap the days you want to plan, or pick a quick option above.'
        )}
      </div>
      {full && <p className="note">That's the most for one plan ({MAX_PLAN_DAYS} days). Make another plan for more.</p>}
      {anyTaken && <p className="note">Days with a dot are already in another plan. We'll ask what to do about them.</p>}
    </div>
  )
}
