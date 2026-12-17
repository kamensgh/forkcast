import { INGREDIENTS } from '../data/ingredients'
import { RECIPE_BY_ID } from '../data/recipes'
import { SUPERMARKET_BY_ID } from '../data/supermarkets'
import type { Aisle, Ingredient, Pantry, Plan, Recipe } from '../types'
import { portionFor } from './portion'

export const PERISHABLE: Aisle[] = ['Fruit & Veg', 'Meat & Fish', 'Dairy, Eggs & Chilled', 'Bakery']

export const AISLE_ORDER: Aisle[] = [
  'Fruit & Veg',
  'Meat & Fish',
  'Dairy, Eggs & Chilled',
  'Bakery',
  'Cupboard',
  'Frozen',
  'Herbs & Spices',
]

export function scale(recipe: Recipe, household: number): number {
  return household / recipe.servings
}

/**
 * Total quantity of every ingredient the given recipes need, scaled to the household
 * and (when a calorie goal is given) to the portion size that meets it.
 */
export function needsFor(recipes: Recipe[], household: number, calories?: number): Map<string, number> {
  const needs = new Map<string, number>()
  for (const recipe of recipes) {
    const k = scale(recipe, household) * (calories ? portionFor(recipe, calories) : 1)
    for (const ri of recipe.ingredients) {
      needs.set(ri.id, (needs.get(ri.id) ?? 0) + ri.qty * k)
    }
  }
  return needs
}

export function planRecipes(plan: Plan): Recipe[] {
  const out: Recipe[] = []
  for (const day of plan.days) {
    for (const m of Object.values(day.meals)) {
      const recipe = m && RECIPE_BY_ID[m.recipeId]
      if (recipe) out.push(recipe)
    }
  }
  return out
}

export interface ShoppingItem {
  ingredient: Ingredient
  need: number
  have: number
  toBuy: number
  packs: number
  cost: number
  /** Quantity left over from bought packs after this week's meals. */
  leftover: number
}

export interface CostSummary {
  items: ShoppingItem[]
  staples: Ingredient[]
  total: number
  /** Value of perishable food bought but not used by the plan. */
  wasteValue: number
  /** Value of pantry stock the plan uses up. */
  pantrySaving: number
}

const EPS = 1e-6

export function summarise(needs: Map<string, number>, pantry: Pantry, supermarketId: string): CostSummary {
  const priceIndex = SUPERMARKET_BY_ID[supermarketId]?.priceIndex ?? 1
  const items: ShoppingItem[] = []
  const staples: Ingredient[] = []
  let total = 0
  let wasteValue = 0
  let pantrySaving = 0

  for (const [id, need] of needs) {
    const ingredient = INGREDIENTS[id]
    if (!ingredient) continue
    if (ingredient.staple) {
      staples.push(ingredient)
      continue
    }
    const unitPrice = (ingredient.packPrice * priceIndex) / ingredient.packSize
    const have = Math.min(pantry[id] ?? 0, need)
    pantrySaving += have * unitPrice
    const toBuy = Math.max(0, need - have)
    const packs = toBuy > EPS ? Math.ceil(toBuy / ingredient.packSize - EPS) : 0
    const cost = packs * ingredient.packPrice * priceIndex
    const leftover = packs * ingredient.packSize - toBuy
    total += cost
    if (PERISHABLE.includes(ingredient.aisle)) wasteValue += leftover * unitPrice
    items.push({ ingredient, need, have, toBuy, packs, cost, leftover })
  }

  items.sort(
    (a, b) =>
      AISLE_ORDER.indexOf(a.ingredient.aisle) - AISLE_ORDER.indexOf(b.ingredient.aisle) ||
      a.ingredient.name.localeCompare(b.ingredient.name),
  )
  staples.sort((a, b) => a.name.localeCompare(b.name))
  return { items, staples, total, wasteValue, pantrySaving }
}

export function shoppingList(plan: Plan, household: number, pantry: Pantry, supermarketId: string, calories?: number): CostSummary {
  return summarise(needsFor(planRecipes(plan), household, calories), pantry, supermarketId)
}

/** Format a quantity with its unit for display. */
export function formatQty(qty: number, unit: Ingredient['unit']): string {
  const n = qty >= 10 ? Math.round(qty) : Math.round(qty * 10) / 10
  switch (unit) {
    case 'g':
      return n >= 1000 ? `${Math.round(n / 100) / 10} kg` : `${n} g`
    case 'ml':
      return n >= 1000 ? `${Math.round(n / 100) / 10} L` : `${n} ml`
    case 'slice':
      return `${n} slice${n === 1 ? '' : 's'}`
    case 'clove':
      return `${n} clove${n === 1 ? '' : 's'}`
    default:
      return `×${n}`
  }
}

export const gbp = (n: number) => `£${n.toFixed(2)}`
