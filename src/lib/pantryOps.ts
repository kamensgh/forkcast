import { INGREDIENTS } from '../data/ingredients'
import type { Pantry, Recipe } from '../types'
import { getStored, setStored } from './storage'

// The pantry keeps itself up to date: ticking bought items adds them, cooking a meal uses them up.
// Cupboard staples (salt, oil, spices) aren't tracked.

const round = (n: number) => Math.round(n * 100) / 100

export function addToPantry(id: string, qty: number) {
  if (!INGREDIENTS[id] || INGREDIENTS[id].staple || !qty) return
  const pantry = getStored<Pantry>('pantry', {})
  const next = round((pantry[id] ?? 0) + qty)
  const copy = { ...pantry }
  if (next > 0) copy[id] = next
  else delete copy[id]
  setStored('pantry', copy)
}

/** Take what a cooked recipe used out of the pantry. Returns what was taken. */
export function consumeRecipe(recipe: Recipe, scale: number): Record<string, number> {
  const pantry = { ...getStored<Pantry>('pantry', {}) }
  const used: Record<string, number> = {}
  for (const ri of recipe.ingredients) {
    const ing = INGREDIENTS[ri.id]
    if (!ing || ing.staple || !pantry[ri.id]) continue
    const take = Math.min(pantry[ri.id], ri.qty * scale)
    used[ri.id] = round(take)
    const left = round(pantry[ri.id] - take)
    if (left > 0) pantry[ri.id] = left
    else delete pantry[ri.id]
  }
  setStored('pantry', pantry)
  return used
}
