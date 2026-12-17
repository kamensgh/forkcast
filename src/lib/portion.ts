import type { MealType, Preferences, Recipe } from '../types'

/** Share of the daily calorie goal each meal should provide. */
export const MEAL_SHARE: Record<MealType, number> = { breakfast: 0.25, lunch: 0.35, dinner: 0.4 }

const MIN = 0.75
const MAX = 2

/**
 * Portion multiplier (per person) that brings a recipe close to its meal's
 * calorie target, rounded to quarter portions so it's practical to cook.
 */
export function portionFor(recipe: Recipe, calories: number): number {
  const target = calories * MEAL_SHARE[recipe.meal]
  const raw = target / recipe.kcal
  const clamped = Math.min(MAX, Math.max(MIN, raw))
  return Math.round(clamped * 4) / 4
}

export function portionKcal(recipe: Recipe, prefs: Pick<Preferences, 'calories'>): number {
  return Math.round(recipe.kcal * portionFor(recipe, prefs.calories))
}

export function portionProtein(recipe: Recipe, prefs: Pick<Preferences, 'calories'>): number {
  return Math.round(recipe.protein * portionFor(recipe, prefs.calories))
}
