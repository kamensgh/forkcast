import type { Plan } from '../types'
import { getStored, setStored, sharedStore, useStored } from './storage'

/**
 * The family's plans. Each covers its own set of dates (a week, or any days picked on the calendar).
 * A new plan is a draft until every meal is locked in and it's accepted.
 */
export interface SavedPlan {
  id: string
  /** Kept for plans saved by older versions; the date range is shown instead. */
  name?: string
  savedAt: string
  plan: Plan
  /** Not accepted yet. */
  draft?: boolean
}

const KEY = 'savedPlans'
const store = sharedStore<SavedPlan[]>(KEY, [])
/** Older plans beyond this are dropped, to keep the phone's storage small. */
const MAX = 40
/** Longest plan the planner builds in one go. */
export const MAX_PLAN_DAYS = 14

export const usePlans = () => useStored<SavedPlan[]>(KEY, [])[0]
export const getPlans = () => store.get()

/** yyyy-mm-dd in the phone's own time zone. */
export function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const fromIso = (iso: string) => new Date(iso + 'T12:00:00')

/** Monday of the week containing `from` (at midday, to stay clear of clock changes). */
export function mondayOf(from = new Date()): Date {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** True when `b` is the calendar day after `a` (both yyyy-mm-dd). */
export const nextDay = (a: string, b: string) => localIso(addDays(fromIso(a), 1)) === b

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => fromIso(iso).toLocaleDateString('en-GB', o)

/** "Mon 14 – Sun 20 Dec", "Mon 21 Dec", or "3 days · 14–19 Dec" when the days aren't in a row. */
export function planLabel(plan: Plan): string {
  const dates = plan.days.map((d) => d.date)
  if (!dates.length) return 'Empty plan'
  const first = dates[0]
  const last = dates[dates.length - 1]
  if (dates.length === 1) return fmt(first, { weekday: 'short', day: 'numeric', month: 'short' })
  const inRow = dates.every((d, i) => i === 0 || nextDay(dates[i - 1], d))
  const sameMonth = first.slice(0, 7) === last.slice(0, 7)
  if (inRow) return `${fmt(first, sameMonth ? { weekday: 'short', day: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' })} – ${fmt(last, { weekday: 'short', day: 'numeric', month: 'short' })}`
  return `${dates.length} days · ${fmt(first, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })}–${fmt(last, { day: 'numeric', month: 'short' })}`
}

export type PlanStatus = 'now' | 'upcoming' | 'past'
export function planStatus(plan: Plan, today: string): PlanStatus {
  const dates = plan.days.map((d) => d.date)
  if (dates.includes(today)) return 'now'
  if (dates.some((d) => d > today)) return 'upcoming'
  return 'past'
}

type Slots = { total: number; locked: number }
export function lockCount(plan: Plan): Slots {
  let total = 0
  let locked = 0
  for (const d of plan.days)
    for (const m of Object.values(d.meals)) {
      if (!m) continue
      total++
      if (m.locked) locked++
    }
  return { total, locked }
}

/** Which plan feeds a given date: accepted plans win over drafts, then the most recently saved. */
export function planForDate(plans: SavedPlan[], date: string): { entry: SavedPlan; index: number } | null {
  let best: { entry: SavedPlan; index: number } | null = null
  for (const entry of plans) {
    const index = entry.plan.days.findIndex((d) => d.date === date)
    if (index === -1) continue
    if (!best || (best.entry.draft && !entry.draft) || (!!best.entry.draft === !!entry.draft && entry.savedAt > best.entry.savedAt)) best = { entry, index }
  }
  return best
}

const write = (next: SavedPlan[]) => store.set(next, true)

/** Adds a new draft plan. Returns its id, or null when the phone's storage is full. */
export function addPlan(plan: Plan): string | null {
  const id = `p-${Date.now().toString(36)}`
  const entry: SavedPlan = { id, savedAt: new Date().toISOString(), plan: { ...plan, savedId: id }, draft: true }
  return write([entry, ...store.get()].slice(0, MAX)) ? id : null
}

/** Saves changes to a plan (meals swapped, locked, cooked…). */
export function updatePlan(id: string, plan: Plan): boolean {
  return write(store.get().map((e) => (e.id === id ? { ...e, plan: { ...plan, savedId: id }, savedAt: new Date().toISOString() } : e)))
}

export function acceptPlan(id: string): boolean {
  return write(store.get().map((e) => (e.id === id ? { ...e, draft: undefined, savedAt: new Date().toISOString() } : e)))
}

export function deletePlan(id: string) {
  write(store.get().filter((e) => e.id !== id))
}

/**
 * Before plans were a list there was one current plan (stored as 'plan'). Fold it into the list once,
 * so nothing the family had is lost. Returns the id it ended up under.
 */
export function adoptLegacyPlan(): string | null {
  const legacy = getStored<Plan | null>('plan', null)
  if (!legacy?.days?.length) return null
  const plans = store.get()
  const same = legacy.savedId ? plans.find((e) => e.id === legacy.savedId) : undefined
  const { locked, total } = lockCount(legacy)
  let id: string | null
  if (same) {
    updatePlan(same.id, legacy)
    if (locked < total && !same.draft) write(store.get().map((e) => (e.id === same.id ? { ...e, draft: true } : e)))
    id = same.id
  } else {
    id = addPlan(legacy)
  }
  if (id) setStored('plan', null)
  return id
}

/** Days of `dates` already in other plans, per plan, e.g. to ask before a new plan takes them over. */
export function overlaps(plans: SavedPlan[], dates: string[]): { entry: SavedPlan; days: string[] }[] {
  const want = new Set(dates)
  return plans.map((entry) => ({ entry, days: entry.plan.days.map((d) => d.date).filter((d) => want.has(d)) })).filter((o) => o.days.length > 0)
}

/** A plan without the given days. Big-pot leftovers whose cooking day is dropped become ordinary meals. */
export function withoutDates(plan: Plan, dates: Set<string>): Plan {
  const newIndex = new Map<number, number>()
  plan.days.forEach((d, i) => {
    if (!dates.has(d.date)) newIndex.set(i, newIndex.size)
  })
  const days = plan.days
    .filter((d) => !dates.has(d.date))
    .map((d) => ({
      ...d,
      meals: Object.fromEntries(
        Object.entries(d.meals).map(([k, m]) => {
          if (!m || m.leftoverOf === undefined) return [k, m]
          const to = newIndex.get(m.leftoverOf)
          return [k, to === undefined ? { ...m, leftoverOf: undefined } : { ...m, leftoverOf: to }]
        }),
      ),
    }))
  return { ...plan, days }
}

/** Hands the given days over to a new plan: other plans drop them, and a plan left with no days is deleted. */
export function releaseDates(dates: string[], keepId?: string): boolean {
  const gone = new Set(dates)
  const next = store
    .get()
    .map((e) => (e.id === keepId || !e.plan.days.some((d) => gone.has(d.date)) ? e : { ...e, plan: withoutDates(e.plan, gone) }))
    .filter((e) => e.plan.days.length > 0)
  return write(next)
}
