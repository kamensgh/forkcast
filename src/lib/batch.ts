import type { MealType, Plan, PlannedMeal, Preferences } from '../types'
import { nextDay } from './savedPlans'

/** Leftovers only carry over to the very next calendar day (a plan may skip days). */
const follows = (plan: Plan, day: number) => !!plan.days[day] && !!plan.days[day - 1] && nextDay(plan.days[day - 1].date, plan.days[day].date)

// Big-pot cooking: cook once, eat it again on the following day(s).
// Leftover days keep the same recipe (so the shopping list buys enough for the whole pot)
// and are marked `leftoverOf` the day it was cooked.

const setMeal = (plan: Plan, day: number, meal: MealType, pm: PlannedMeal | undefined): Plan => ({
  ...plan,
  days: plan.days.map((d, i) => {
    if (i !== day) return d
    const meals = { ...d.meals }
    if (pm) meals[meal] = pm
    else delete meals[meal]
    return { ...d, meals }
  }),
})

/** How many days a pot cooked on `day` covers (1 = just that day). */
export function potDays(plan: Plan, day: number, meal: MealType): number {
  let n = 1
  while (plan.days[day + n]?.meals[meal]?.leftoverOf === day) n++
  return n
}

/** Make the meal on `day` a big pot that also feeds the next `extra` days. */
export function makeBigPot(plan: Plan, day: number, meal: MealType, extra: number): Plan {
  const base = plan.days[day]?.meals[meal]
  if (!base) return plan
  let next = clearBigPot(plan, day, meal, () => undefined)
  next = setMeal(next, day, meal, { ...base, leftoverOf: undefined, locked: true })
  for (let i = 1; i <= extra && day + i < plan.days.length && follows(plan, day + i); i++) {
    next = setMeal(next, day + i, meal, { recipeId: base.recipeId, locked: true, leftoverOf: day })
  }
  return next
}

/** Undo a big pot: leftover days get `replace(day)` (a fresh recipe) instead. */
export function clearBigPot(plan: Plan, day: number, meal: MealType, replace: (day: number, plan: Plan) => PlannedMeal | undefined): Plan {
  let next = plan
  for (let i = day + 1; next.days[i]?.meals[meal]?.leftoverOf === day; i++) {
    next = setMeal(next, i, meal, { recipeId: next.days[i].meals[meal]!.recipeId })
    next = setMeal(next, i, meal, replace(i, next) ?? next.days[i].meals[meal])
  }
  return next
}

/**
 * Apply the "big-pot dinners" setting to a fresh plan: dinner is cooked every `days` days
 * and eaten as leftovers in between. Meals the family locked are left alone.
 */
export function autoBigPots(plan: Plan, prefs: Pick<Preferences, 'batchDays'>, meal: MealType = 'dinner'): Plan {
  const n = prefs.batchDays ?? 1
  if (n < 2) return plan
  let next = plan
  let d = 0
  while (d < next.days.length) {
    const pm = next.days[d].meals[meal]
    // Skip empty slots, existing leftovers and meals the family locked (they chose those themselves).
    if (!pm || pm.leftoverOf !== undefined || pm.locked) {
      d++
      continue
    }
    let extra = 0
    while (extra < n - 1 && d + extra + 1 < next.days.length && follows(next, d + extra + 1)) {
      const target = next.days[d + extra + 1].meals[meal]
      if (!target || (target.locked && target.leftoverOf === undefined)) break
      extra++
    }
    if (extra) next = makeBigPot(next, d, meal, extra)
    d += extra + 1
  }
  return next
}

/**
 * Take one meal out of the plan (the family won't need it). A big pot cooked that day leaves its
 * leftover days as ordinary meals of the same dish; leftovers after a removed leftover day do too.
 */
export function removeMeal(plan: Plan, day: number, meal: MealType): Plan {
  const pm = plan.days[day]?.meals[meal]
  if (!pm) return plan
  let next = plan
  if (pm.leftoverOf === undefined) next = clearBigPot(next, day, meal, () => undefined)
  else
    for (let i = day + 1; next.days[i]?.meals[meal]?.leftoverOf === pm.leftoverOf; i++) {
      const m = next.days[i].meals[meal]!
      next = setMeal(next, i, meal, { recipeId: m.recipeId, locked: m.locked, cooked: m.cooked })
    }
  return setMeal(next, day, meal, undefined)
}
