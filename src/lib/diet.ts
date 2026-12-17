import { INGREDIENTS } from '../data/ingredients'
import type { Allergy, Diet, Flag, Preferences, Recipe } from '../types'

// Keyed by the recipe object, so an edited (re-saved) recipe gets fresh flags.
const flagCache = new WeakMap<Recipe, Set<Flag>>()

export function recipeFlags(recipe: Recipe): Set<Flag> {
  let flags = flagCache.get(recipe)
  if (!flags) {
    flags = new Set()
    for (const ri of recipe.ingredients) {
      for (const f of INGREDIENTS[ri.id]?.flags ?? []) flags.add(f)
    }
    flagCache.set(recipe, flags)
  }
  return flags
}

const DIET_EXCLUDES: Record<Diet, Flag[]> = {
  none: [],
  pescatarian: ['meat'],
  vegetarian: ['meat', 'fish'],
  vegan: ['meat', 'fish', 'dairy', 'egg', 'honey'],
}

const ALLERGY_FLAG: Record<Allergy, Flag> = {
  gluten: 'gluten',
  dairy: 'dairy',
  nuts: 'nuts',
  egg: 'egg',
  fish: 'fish',
}

export function fitsDiet(recipe: Recipe, diet: Diet, allergies: Allergy[], dislikes: string[] = []): boolean {
  const flags = recipeFlags(recipe)
  if (DIET_EXCLUDES[diet].some((f) => flags.has(f))) return false
  if (allergies.some((a) => flags.has(ALLERGY_FLAG[a]))) return false
  if (dislikes.length && recipe.ingredients.some((ri) => dislikes.includes(ri.id))) return false
  return true
}

export function fitsPrefs(recipe: Recipe, prefs: Preferences): boolean {
  return fitsDiet(recipe, prefs.diet, prefs.allergies, prefs.dislikes)
}

export function dietLabels(recipe: Recipe): string[] {
  const f = recipeFlags(recipe)
  const labels: string[] = []
  if (!DIET_EXCLUDES.vegan.some((x) => f.has(x))) labels.push('Vegan')
  else if (!DIET_EXCLUDES.vegetarian.some((x) => f.has(x))) labels.push('Vegetarian')
  else if (!f.has('meat')) labels.push('Pescatarian')
  if (!f.has('gluten')) labels.push('Gluten-free')
  if (!f.has('dairy')) labels.push('Dairy-free')
  if (!f.has('nuts')) labels.push('Nut-free')
  if (recipe.protein >= 30) labels.push('High protein')
  return labels
}

export function ingredientFitsDiet(id: string, diet: Diet, allergies: Allergy[]): boolean {
  const flags = INGREDIENTS[id]?.flags ?? []
  return !flags.some((f) => DIET_EXCLUDES[diet].includes(f) || allergies.some((a) => ALLERGY_FLAG[a] === f))
}
