import { useSyncExternalStore } from 'react'
import { sharedStore } from './storage'
import { INGREDIENT_LIST, INGREDIENTS } from '../data/ingredients'
import { RECIPE_BY_ID, RECIPES } from '../data/recipes'
import type { Ingredient, Recipe } from '../types'

// The family's own foods and recipes, saved on this device.
// They're merged into the built-in ingredient and recipe lists, so the planner, shopping list,
// diet filters and pantry treat them exactly like the built-in ones.
const store = sharedStore<CustomData>('custom', { ingredients: [], recipes: [] })

export interface CustomData {
  ingredients: Ingredient[]
  recipes: Recipe[]
}

const BUILT_IN_RECIPES = new Set(RECIPES.map((r) => r.id))
const BUILT_IN_INGREDIENTS = new Set(INGREDIENT_LIST.map((i) => i.id))

/** Swap the previous custom entries in the shared lists for the new ones, in place. */
function apply(next: CustomData) {
  for (let i = INGREDIENT_LIST.length - 1; i >= 0; i--) {
    const id = INGREDIENT_LIST[i].id
    if (!BUILT_IN_INGREDIENTS.has(id)) {
      INGREDIENT_LIST.splice(i, 1)
      delete INGREDIENTS[id]
    }
  }
  for (const ing of next.ingredients) {
    INGREDIENT_LIST.push(ing)
    INGREDIENTS[ing.id] = ing
  }
  for (let i = RECIPES.length - 1; i >= 0; i--) {
    const id = RECIPES[i].id
    if (!BUILT_IN_RECIPES.has(id)) {
      RECIPES.splice(i, 1)
      delete RECIPE_BY_ID[id]
    }
  }
  for (const r of next.recipes) {
    RECIPES.push(r)
    RECIPE_BY_ID[r.id] = r
  }
}

function normalise(d: Partial<CustomData> | undefined): CustomData {
  return { ingredients: d?.ingredients ?? [], recipes: d?.recipes ?? [] }
}

let data = normalise(store.get())
apply(data)
const listeners = new Set<() => void>()
// Saved here or arriving from another family phone: merge into the shared lists, then tell screens.
store.subscribe(() => {
  data = normalise(store.get())
  apply(data)
  listeners.forEach((l) => l())
})

function write(next: CustomData): boolean {
  return store.set(next, true)
}

export function useCustom(): CustomData {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => data,
  )
}

export const isCustomRecipe = (id: string) => !BUILT_IN_RECIPES.has(id)

export function newId(prefix: string, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'item'
  return `${prefix}-${slug}-${Date.now().toString(36)}`
}

export function saveIngredient(ing: Ingredient): boolean {
  return write({ ...data, ingredients: [...data.ingredients.filter((i) => i.id !== ing.id), ing] })
}

export function saveRecipe(recipe: Recipe): boolean {
  const exists = data.recipes.some((r) => r.id === recipe.id)
  const recipes = exists ? data.recipes.map((r) => (r.id === recipe.id ? recipe : r)) : [...data.recipes, recipe]
  return write({ ...data, recipes })
}

export function deleteRecipe(id: string) {
  write({ ...data, recipes: data.recipes.filter((r) => r.id !== id) })
}
