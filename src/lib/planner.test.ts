import { describe, expect, it } from 'vitest'
import { INGREDIENTS } from '../data/ingredients'
import { RECIPES, RECIPE_BY_ID } from '../data/recipes'
import type { Plan, Preferences } from '../types'
import { fitsDiet, recipeFlags } from './diet'
import { generatePlan, repairPlan, swapOptions } from './planner'
import { planRecipes, shoppingList } from './shopping'

const base: Preferences = {
  name: '',
  household: 2,
  diet: 'none',
  allergies: [],
  dislikes: [],
  calories: 2000,
  supermarket: 'tesco',
  supermarkets: ['tesco'],
  budget: 60,
  meals: { breakfast: true, lunch: true, dinner: true },
  maxMinutes: 60,
  goal: 'balanced',
  days: 7,
}

describe('data integrity', () => {
  it('every recipe ingredient exists', () => {
    for (const r of RECIPES) for (const ri of r.ingredients) expect(INGREDIENTS[ri.id], `${r.id}:${ri.id}`).toBeDefined()
  })
  it('has enough options for every diet and meal', () => {
    for (const diet of ['none', 'vegetarian', 'vegan', 'pescatarian'] as const) {
      for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
        const n = RECIPES.filter((r) => r.meal === meal && fitsDiet(r, diet, [])).length
        expect(n, `${diet}/${meal}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})

describe('generatePlan', () => {
  it('fills every enabled slot for every day', () => {
    const plan = generatePlan(base, {}, { seed: 1 })
    expect(plan.days).toHaveLength(7)
    for (const d of plan.days) expect(Object.keys(d.meals).sort()).toEqual(['breakfast', 'dinner', 'lunch'])
  })

  it('never breaks diet or allergy rules', () => {
    const prefs = { ...base, diet: 'vegan' as const, allergies: ['gluten' as const] }
    for (let seed = 0; seed < 5; seed++) {
      for (const r of planRecipes(generatePlan(prefs, {}, { seed }))) {
        const f = recipeFlags(r)
        for (const bad of ['meat', 'fish', 'dairy', 'egg', 'honey', 'gluten'] as const) expect(f.has(bad), `${r.id} has ${bad}`).toBe(false)
      }
    }
  })

  it('is reproducible for a seed', () => {
    expect(generatePlan(base, {}, { seed: 42 }).days).toEqual(generatePlan(base, {}, { seed: 42 }).days)
  })

  it('keeps locked meals when regenerating', () => {
    const first = generatePlan(base, {}, { seed: 3 })
    first.days[2].meals.dinner = { recipeId: 'spag-bol', locked: true }
    const next = generatePlan(base, {}, { seed: 99, previous: first })
    expect(next.days[2].meals.dinner).toEqual({ recipeId: 'spag-bol', locked: true })
  })

  it('drops locked meals that no longer fit the diet', () => {
    const first = generatePlan(base, {}, { seed: 3 })
    first.days[1].meals.dinner = { recipeId: 'spag-bol', locked: true }
    const next = generatePlan({ ...base, diet: 'vegan' }, {}, { seed: 3, previous: first })
    expect(next.days[1].meals.dinner?.recipeId).not.toBe('spag-bol')
  })

  it('a tighter budget gives a cheaper list', () => {
    const rich = shoppingList(generatePlan({ ...base, budget: 200 }, {}, { seed: 5 }), 2, {}, 'tesco').total
    const tight = shoppingList(generatePlan({ ...base, budget: 30, goal: 'budget' }, {}, { seed: 5 }), 2, {}, 'tesco').total
    expect(tight).toBeLessThan(rich)
  })

  it("stays within a budget that can be met, instead of creeping a pound or so over", () => {
    // New users' settings. These seeds used to land just over £80 and £90.
    const family = { ...base, ghanaShare: 0.5, maxMinutes: 90 }
    for (const [budget, seed] of [[80, 1], [80, 2], [90, 3]]) {
      const total = shoppingList(generatePlan({ ...family, budget }, {}, { seed }), 2, {}, 'tesco', 2000).total
      expect(total, `£${budget} seed ${seed}`).toBeLessThanOrEqual(budget)
    }
  }, 20000)

  it('uses pantry stock when it has it', () => {
    const pantry = { yam: 3000, gardenegg: 600, blackeyed: 1600 }
    // Summed over a few seeds so one lucky draw can't decide it.
    const usesStock = (p: typeof pantry | Record<string, never>) =>
      [1, 2, 3, 4, 5].reduce(
        (n, seed) => n + planRecipes(generatePlan({ ...base, diet: 'vegetarian' }, p, { seed })).filter((r) => r.ingredients.some((ri) => ri.id in pantry)).length,
        0,
      )
    const withStock = usesStock(pantry)
    expect(withStock).toBeGreaterThanOrEqual(3)
    expect(withStock).toBeGreaterThan(usesStock({}))
  })
})

describe('shoppingList', () => {
  it('rounds up to whole packs and subtracts the pantry', () => {
    const plan = { createdAt: '', days: [{ date: '2026-12-14', meals: { dinner: { recipeId: 'spag-bol' } } }] }
    const list = shoppingList(plan, 2, { spaghetti: 500 }, 'tesco')
    const mince = list.items.find((i) => i.ingredient.id === 'mince')!
    expect(mince.packs).toBe(1)
    expect(mince.leftover).toBe(250)
    const spaghetti = list.items.find((i) => i.ingredient.id === 'spaghetti')!
    expect(spaghetti.packs).toBe(0)
    expect(list.staples.map((s) => s.id)).toContain('oil')
  })

  it('cheaper shops cost less', () => {
    const plan = generatePlan(base, {}, { seed: 2 })
    expect(shoppingList(plan, 2, {}, 'aldi').total).toBeLessThan(shoppingList(plan, 2, {}, 'waitrose').total)
  })
})

describe('swapOptions', () => {
  it('offers alternatives of the same meal type that fit the diet', () => {
    const prefs = { ...base, diet: 'vegetarian' as const }
    const plan = generatePlan(prefs, {}, { seed: 4 })
    const opts = swapOptions(plan, 0, 'dinner', prefs, {})
    expect(opts.length).toBeGreaterThan(0)
    for (const o of opts) {
      expect(o.recipe.meal).toBe('dinner')
      expect(fitsDiet(o.recipe, 'vegetarian', [])).toBe(true)
      expect(o.recipe.id).not.toBe(plan.days[0].meals.dinner!.recipeId)
    }
    expect(RECIPE_BY_ID[opts[0].recipe.id]).toBeDefined()
  })
})

describe('portions', () => {
  it('sizes days close to the calorie goal', async () => {
    const { portionKcal } = await import('./portion')
    for (const calories of [1600, 2000, 2600]) {
      const prefs = { ...base, calories }
      const plan = generatePlan(prefs, {}, { seed: 11 })
      const avg = plan.days.reduce((s, d) => s + Object.values(d.meals).reduce((x, m) => x + portionKcal(RECIPE_BY_ID[m!.recipeId], prefs), 0), 0) / plan.days.length
      expect(Math.abs(avg - calories) / calories, `goal ${calories}, got ${avg}`).toBeLessThan(0.08)
    }
  })
})

describe('shops', () => {
  it('picks the cheapest of the household shops', async () => {
    const { cheapestOf } = await import('../data/supermarkets')
    expect(cheapestOf(['waitrose', 'tesco', 'aldi'])).toBe('aldi')
    expect(cheapestOf(['ms', 'sainsburys'])).toBe('sainsburys')
  })
})

describe('repairPlan', () => {
  it('replaces only meals whose recipe no longer exists', () => {
    const plan = generatePlan(base, {}, { seed: 4 })
    plan.days[2].meals.dinner = { recipeId: 'deleted-recipe' }
    const fixed = repairPlan(plan, base, {})
    expect(RECIPE_BY_ID[fixed.days[2].meals.dinner!.recipeId]).toBeDefined()
    expect(fixed.days[2].meals.lunch).toEqual(plan.days[2].meals.lunch)
    for (const i of [0, 1, 3, 4, 5, 6]) expect(fixed.days[i]).toEqual(plan.days[i])
  })
})

describe('Ghanaian / continental mix', () => {
  const share = (p: Plan) => {
    const rs = p.days.flatMap((d) => Object.values(d.meals)).map((m) => RECIPE_BY_ID[m!.recipeId])
    return rs.filter((r) => r.cuisine === 'Ghanaian').length / rs.length
  }
  it('keeps to only Ghanaian or only continental', () => {
    for (const seed of [1, 2, 3]) {
      expect(share(generatePlan({ ...base, ghanaShare: 1 }, {}, { seed }))).toBe(1)
      expect(share(generatePlan({ ...base, ghanaShare: 0 }, {}, { seed }))).toBe(0)
    }
  })
  it('lands near the chosen mix', () => {
    for (const target of [0.25, 0.5, 0.75]) {
      const avg = [1, 2, 3, 4].reduce((s, seed) => s + share(generatePlan({ ...base, ghanaShare: target }, {}, { seed })), 0) / 4
      expect(Math.abs(avg - target)).toBeLessThan(0.15)
    }
  }, 30000)
})

describe('only-continental and locked meals', () => {
  it('replaces locked Ghanaian meals when switching to only continental', () => {
    const first = generatePlan({ ...base, ghanaShare: 1 }, {}, { seed: 7 })
    first.days[0].meals.dinner = { ...first.days[0].meals.dinner!, locked: true }
    const next = generatePlan({ ...base, ghanaShare: 0 }, {}, { seed: 8, previous: first })
    expect(RECIPE_BY_ID[next.days[0].meals.dinner!.recipeId].cuisine).not.toBe('Ghanaian')
  })
})

describe('chosen cuisines', () => {
  it('only plans dinners from the picked cuisines, borrowing where a meal has too few', () => {
    const plan = generatePlan({ ...base, cuisines: ['italian', 'mexican'] }, {}, { seed: 3 })
    const dinners = plan.days.map((d) => RECIPE_BY_ID[d.meals.dinner!.recipeId].cuisine)
    expect(dinners.every((c) => c === 'Italian' || c === 'Mexican')).toBe(true)
    // No Italian or Mexican breakfasts exist, so breakfast still gets filled.
    expect(plan.days.every((d) => d.meals.breakfast)).toBe(true)
  })
  it('treats an empty choice as every cuisine', () => {
    const plan = generatePlan({ ...base, cuisines: [] }, {}, { seed: 3 })
    expect(plan.days.every((d) => d.meals.dinner)).toBe(true)
  })
})
