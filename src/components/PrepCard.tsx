import { useMemo, useState } from 'react'
import { prepCalendar, prepTasks } from '../lib/prep'
import { localIso } from '../lib/savedPlans'
import { useStored } from '../lib/storage'
import type { Plan } from '../types'

const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** One folding card above Today: the prep jobs to do today and tomorrow (thaw tonight, start long cooks…), each day in its own section. */
export function PrepCard({ plans, today, tomorrow }: { plans: Plan[]; today: string; tomorrow: string }) {
  const [done, setDone] = useStored<string[]>('prepDone', [])
  // Folded by default; remembered on this phone only (not shared through family sync).
  const [collapsed, setCollapsed] = useStored<boolean>('prepCollapsed', true)
  // Today's and tomorrow's meals may come from different plans.
  const all = useMemo(() => plans.flatMap((p) => prepTasks(p)), [plans])
  const days = [
    { date: today, title: 'Today', tasks: all.filter((t) => localIso(t.when) === today) },
    { date: tomorrow, title: 'Tomorrow', tasks: all.filter((t) => localIso(t.when) === tomorrow) },
  ].filter((d) => d.tasks.length)
  // Always shown on Home, so the family knows there's nothing to get ready.
  if (!days.length)
    return (
      <div className="card prep-card collapsed">
        <div className="prep-toggle prep-empty">
          <h3>⏰ Prep ahead</h3>
          <span className="fine">Nothing to prep</span>
        </div>
      </div>
    )
  const isDone = (t: (typeof all)[number]) => done.includes(t.id + t.when.toISOString())
  const todo = days.reduce((n, d) => n + d.tasks.filter((t) => !isDone(t)).length, 0)
  return (
    <div className={`card prep-card${collapsed ? ' collapsed' : ''}`}>
      <button className="prep-toggle" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls="prep-body">
        <h3>⏰ Prep ahead</h3>
        <span className="fine">{todo ? `${todo} to do` : 'All done ✓'}</span>
        <svg className="chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden>
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {!collapsed && (
        <div id="prep-body" className="prep-body">
          {days.map((d) => (
            <section key={d.date} className="prep-day" aria-label={`Prep ${d.title.toLowerCase()}`}>
              <h4 className="meal-group-title">
                {d.title} <span>{d.tasks.filter((t) => !isDone(t)).length || '✓'}</span>
              </h4>
              <ul className="prep-list">
                {d.tasks.map((t) => {
                  const key = t.id + t.when.toISOString()
                  const on = done.includes(key)
                  return (
                    <li key={key} className={on ? 'done' : ''}>
                      <label>
                        <input type="checkbox" checked={on} onChange={() => setDone(on ? done.filter((x) => x !== key) : [...done.slice(-100), key])} />
                        <span>
                          <strong>{t.kind === 'tonight' ? (d.date === today ? 'Tonight' : 'In the evening') : time(t.when)}</strong> {t.title}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** Download the week's prep jobs as calendar reminders, so the phone alerts even when Forkcast is closed. */
export function PrepCalendarLink({ plan }: { plan: Plan }) {
  const [added, setAdded] = useState(false)
  const [now] = useState(() => new Date())
  const upcoming = useMemo(() => prepTasks(plan).filter((t) => t.when > now), [plan, now])
  if (!upcoming.length) return null
  const download = () => {
    const blob = new Blob([prepCalendar(upcoming)], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'forkcast-prep-reminders.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    setAdded(true)
  }
  return (
    <div className="prep-calendar">
      <button className="link" onClick={download}>
        📅 Add this week's prep reminders to my calendar
      </button>
      {added && <p className="fine">Open the downloaded file to add the reminders. Your phone's calendar will alert you even when Forkcast is closed.</p>}
    </div>
  )
}
