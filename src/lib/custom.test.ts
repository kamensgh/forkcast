import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Preferences } from '../types'

// The custom store persists to localStorage, which Node lacks: give it a simple in-memory one.
beforeAll(() => {
  const mem = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  })
})

const prefs: Preferences = {
  name: '', household: 4, diet: 'none', allergies: [], dislikes: [], calories: 2000, supermarket: 'tesco', supermarkets: ['tesco'],
  budget: 200, meals: { breakfast: true, lunch: true, dinner: true }, maxMinutes: 999, goal: 'balanced', days: 7,
}

describe('own foods and recipes', () => {
  it('flow through diet rules, shopping costs and the planner, and can be deleted', async () => {
    const custom = await import('./custom')
    const { RECIPE_BY_ID } = await import('../data/recipes')
    const { INGREDIENTS } = await import('../data/ingredients')
    const { fitsDiet } = await import('./diet')
    const { shoppingList } = await import('./shopping')
    const { generatePlan } = await import('./planner')

    const herrings = { id: 'food-herrings', name: 'Dried herrings', aisle: 'Cupboard' as const, unit: 'g' as const, packSize: 200, packPrice: 3, flags: ['fish' as const] }
    expect(custom.saveIngredient(herrings)).toBe(true)
    expect(INGREDIENTS['food-herrings']).toBeDefined()

    const recipe = {
      id: 'custom-abom', name: 'Kontomire abom', emoji: '🥬', meal: 'dinner' as const, cuisine: 'Ghanaian', minutes: 30, servings: 4, kcal: 650, protein: 30,
      ingredients: [{ id: 'food-herrings', qty: 150 }, { id: 'kontomire', qty: 400 }, { id: 'yam', qty: 800 }], steps: ['Cook it.'],
    }
    expect(custom.saveRecipe(recipe)).toBe(true)
    expect(RECIPE_BY_ID['custom-abom']).toBeDefined()
    expect(custom.isCustomRecipe('custom-abom')).toBe(true)
    expect(custom.isCustomRecipe('jollof-chicken')).toBe(false)

    // The new food's "fish" flag keeps it away from vegetarians.
    expect(fitsDiet(RECIPE_BY_ID['custom-abom'], 'vegetarian', [])).toBe(false)
    expect(fitsDiet(RECIPE_BY_ID['custom-abom'], 'pescatarian', [])).toBe(true)

    // Locked into a plan, its ingredients are priced on the shopping list.
    const plan = generatePlan(prefs, {}, { seed: 1 })
    plan.days[0].meals.dinner = { recipeId: 'custom-abom', locked: true }
    const regenerated = generatePlan(prefs, {}, { seed: 2, previous: plan })
    expect(regenerated.days[0].meals.dinner?.recipeId).toBe('custom-abom')
    const herringLine = shoppingList(regenerated, 4, {}, 'tesco').items.find((i) => i.ingredient.id === 'food-herrings')
    expect(herringLine?.packs).toBe(1)

    // Editing re-checks diet flags (no stale cache): swap the fish for mushrooms.
    custom.saveRecipe({ ...recipe, ingredients: [{ id: 'mushroom', qty: 300 }, { id: 'kontomire', qty: 400 }, { id: 'yam', qty: 800 }] })
    expect(fitsDiet(RECIPE_BY_ID['custom-abom'], 'vegetarian', [])).toBe(true)

    custom.deleteRecipe('custom-abom')
    expect(RECIPE_BY_ID['custom-abom']).toBeUndefined()
    expect(RECIPE_BY_ID['jollof-chicken']).toBeDefined() // built-ins untouched
  })
})
