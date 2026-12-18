import { RECIPES, RECIPE_BY_ID } from '../data/recipes'
import type { MealType, Pantry, Plan, PlanDay, Preferences, Recipe } from '../types'
import { chosenCuisines, cuisineOf, isGhanaian, mixShare } from './cuisine'
import { fitsPrefs } from './diet'
import { MEAL_SHARE, portionKcal } from './portion'
import { needsFor, summarise } from './shopping'

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner']

/** Small deterministic PRNG so a seed always reproduces the same plan. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Recipes allowed for a meal slot: diet, allergies and dislikes are hard rules; cook time relaxes if needed. */
export function candidatesFor(meal: MealType, prefs: Preferences): Recipe[] {
  let fitting = RECIPES.filter((r) => r.meal === meal && fitsPrefs(r, prefs))
  // Chosen cuisines are a hard rule, unless they'd leave almost nothing to choose from (e.g. no Mexican breakfasts).
  const chosen = chosenCuisines(prefs)
  const styled = fitting.filter((r) => chosen.has(cuisineOf(r)))
  if (styled.length >= 2) fitting = styled
  const quick = fitting.filter((r) => r.minutes <= prefs.maxMinutes)
  return quick.length >= 2 ? quick : fitting
}

type Slot = { day: number; meal: MealType }

export interface Scored {
  score: number
  cost: number
  wasteValue: number
}

export function dayTarget(prefs: Preferences): number {
  const share = MEAL_TYPES.filter((m) => prefs.meals[m]).reduce((s, m) => s + MEAL_SHARE[m], 0)
  return prefs.calories * share
}

/** Score added the moment a plan costs more than its budget. */
const OVER_BUDGET_STEP = 4

/** Lower is better. Balances calorie fit, cost against budget, food waste, variety and the user's goal. */
export function scorePlan(
  assign: (Recipe | undefined)[][],
  prefs: Preferences,
  pantry: Pantry,
  jitter: Record<string, number> = {},
): Scored {
  const recipes = assign.flat().filter((r): r is Recipe => !!r)
  const summary = summarise(needsFor(recipes, prefs.household, prefs.calories), pantry, prefs.supermarket)
  const budget = Math.max(prefs.budget, 1)
  const target = dayTarget(prefs)

  let score = 0

  // Calories: how far each day lands from the per-person target.
  for (const day of assign) {
    const kcal = day.reduce((s, r) => s + (r ? portionKcal(r, prefs) : 0), 0)
    if (target > 0) score += (Math.abs(kcal - target) / target) * 3
  }

  // Cost: always prefer cheaper, punish going over budget hard.
  const costWeight = prefs.goal === 'budget' ? 4 : 1.5
  score += (summary.total / budget) * costWeight
  // Going over at all costs a fixed step, so the plan won't trade a pound of overspend for a slightly
  // better calorie fit; past that, every extra pound costs more (when nothing fits, the cheapest wins).
  if (summary.total > budget + 0.005) score += OVER_BUDGET_STEP + ((summary.total - budget) / budget) * 25

  // Waste: perishables bought but not used.
  const wasteWeight = prefs.goal === 'low-waste' ? 12 : 4
  score += (summary.wasteValue / budget) * wasteWeight

  // Variety: repeats cost more the more often they happen, and back-to-back repeats extra.
  const counts = new Map<string, number>()
  for (const r of recipes) counts.set(r.id, (counts.get(r.id) ?? 0) + 1)
  for (const c of counts.values()) if (c > 1) score += (c - 1) * (c - 1) * 0.9
  for (let d = 1; d < assign.length; d++) {
    for (let m = 0; m < assign[d].length; m++) {
      if (assign[d][m] && assign[d][m] === assign[d - 1][m]) score += 1.5
    }
  }

  // Food style: keep the share of Ghanaian meals near what the family asked for.
  const share = mixShare(prefs)
  if (share !== undefined && recipes.length) {
    const ghana = recipes.filter(isGhanaian).length / recipes.length
    score += Math.abs(ghana - share) * 15
  }

  // Goal: protein.
  if (prefs.goal === 'high-protein' && recipes.length) {
    const avg = recipes.reduce((s, r) => s + r.protein, 0) / recipes.length
    score -= (avg / 30) * 3
  }

  // Jitter gives each generation its own personality.
  for (const r of recipes) score += jitter[r.id] ?? 0

  return { score, cost: summary.total, wasteValue: summary.wasteValue }
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

export function nextMonday(from = new Date()): Date {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  const dow = d.getDay() // 0 Sun..6 Sat
  const add = dow === 1 ? 0 : (8 - dow) % 7
  d.setDate(d.getDate() + add)
  return d
}

export interface GenerateOptions {
  seed?: number
  /** Keep locked meals from this plan. */
  previous?: Plan
  startDate?: Date
  /** Exact days to plan (yyyy-mm-dd), e.g. picked on the calendar. */
  dates?: string[]
}

/** The weekly budget, scaled to a plan's number of days. */
export function planBudget(prefs: Pick<Preferences, 'budget'>, days: number): number {
  return (prefs.budget * days) / 7
}

export function generatePlan(weekPrefs: Preferences, pantry: Pantry, opts: GenerateOptions = {}): Plan {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31)
  const rand = mulberry32(seed)
  const mealsOn = MEAL_TYPES.filter((m) => weekPrefs.meals[m])

  // Which days: picked dates, the previous plan's days, or a run of `prefs.days` from the start date.
  const start = opts.startDate ?? nextMonday()
  const dates =
    opts.dates ??
    opts.previous?.days.map((d) => d.date) ??
    Array.from({ length: weekPrefs.days }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return isoDate(d)
    })
  const days = dates.length
  // The budget is weekly; a shorter or longer plan gets its share.
  const prefs = { ...weekPrefs, budget: planBudget(weekPrefs, days) }
  const jitter: Record<string, number> = {}
  for (const r of RECIPES) jitter[r.id] = rand() * 0.6

  const cands: Record<MealType, Recipe[]> = {
    breakfast: candidatesFor('breakfast', prefs),
    lunch: candidatesFor('lunch', prefs),
    dinner: candidatesFor('dinner', prefs),
  }

  // assign[day][mealIndex]
  const assign: (Recipe | undefined)[][] = []
  const locked: boolean[][] = []
  const slots: Slot[] = []
  const chosen = chosenCuisines(prefs)
  for (let d = 0; d < days; d++) {
    assign.push([])
    locked.push([])
    mealsOn.forEach((meal, mi) => {
      const prev = opts.previous?.days[d]?.meals[meal]
      // Locked meals survive regeneration, unless new diet/allergy settings now rule them out.
      const kept = prev?.locked ? RECIPE_BY_ID[prev.recipeId] : undefined
      // Locked meals from a cuisine the family no longer picks are replaced too
      // (unless that meal has to borrow from other cuisines anyway).
      const styleOk = (r: Recipe) => chosen.has(cuisineOf(r)) || !cands[meal].some((c) => chosen.has(cuisineOf(c)))
      const prevRecipe = kept && fitsPrefs(kept, prefs) && styleOk(kept) ? kept : undefined
      if (prevRecipe) {
        assign[d][mi] = prevRecipe
        locked[d][mi] = true
      } else {
        locked[d][mi] = false
        slots.push({ day: d, meal })
      }
    })
  }

  // Coordinate descent from a random start: revisit each free slot and keep whichever recipe lowers the whole-week score.
  const descend = () => {
    for (const { day, meal } of slots) {
      const pool = cands[meal]
      assign[day][mealsOn.indexOf(meal)] = pool.length ? pool[Math.floor(rand() * pool.length)] : undefined
    }
    let best = scorePlan(assign, prefs, pantry, jitter)
    for (let sweep = 0; sweep < 6; sweep++) {
      let improved = false
      const order = [...slots].sort(() => rand() - 0.5)
      for (const { day, meal } of order) {
        const mi = mealsOn.indexOf(meal)
        const current = assign[day][mi]
        let bestRecipe = current
        for (const candidate of cands[meal]) {
          if (candidate === current) continue
          assign[day][mi] = candidate
          const s = scorePlan(assign, prefs, pantry, jitter)
          if (s.score < best.score - 1e-9) {
            best = s
            bestRecipe = candidate
            improved = true
          }
        }
        assign[day][mi] = bestRecipe
      }
      if (!improved) break
    }
    return best
  }

  // One meal at a time can get stuck over budget when a cheaper week needs several changes at once,
  // so a week that's a little over budget gets a couple of fresh starts and the best-scoring one is kept.
  // Far over (more than a fifth) means the budget can't be met with these settings, and retrying doesn't help.
  let result = descend()
  let kept = assign.map((d) => [...d])
  const retryWorthIt = () => result.cost > prefs.budget + 0.005 && result.cost <= prefs.budget * 1.2
  for (let retry = 0; retry < 2 && retryWorthIt(); retry++) {
    const next = descend()
    if (next.score < result.score) {
      result = next
      kept = assign.map((d) => [...d])
    }
  }
  kept.forEach((d, i) => (assign[i] = d))

  const planDays: PlanDay[] = []
  for (let d = 0; d < days; d++) {
    const meals: PlanDay['meals'] = {}
    mealsOn.forEach((meal, mi) => {
      const recipe = assign[d][mi]
      if (!recipe) return
      // A kept big-pot leftover stays a leftover while its pot day still has the same dish.
      const prev = opts.previous?.days[d]?.meals[meal]
      const pot = locked[d][mi] && prev?.leftoverOf !== undefined && assign[prev.leftoverOf]?.[mi] === recipe ? prev.leftoverOf : undefined
      meals[meal] = { recipeId: recipe.id, locked: locked[d][mi] || undefined, ...(pot !== undefined && { leftoverOf: pot }) }
    })
    planDays.push({ date: dates[d], meals })
  }

  return { createdAt: new Date().toISOString(), days: planDays }
}

export interface SwapOption {
  recipe: Recipe
  costDelta: number
  wasteDelta: number
}

/** Rank alternatives for one slot by how well they fit the rest of the week. */
export function swapOptions(plan: Plan, dayIndex: number, meal: MealType, weekPrefs: Preferences, pantry: Pantry): SwapOption[] {
  const prefs = { ...weekPrefs, budget: planBudget(weekPrefs, plan.days.length) }
  const mealsOn = MEAL_TYPES.filter((m) => prefs.meals[m] || plan.days.some((d) => d.meals[m]))
  const assign = plan.days.map((d) => mealsOn.map((m) => (d.meals[m] ? RECIPE_BY_ID[d.meals[m]!.recipeId] : undefined)))
  const mi = mealsOn.indexOf(meal)
  const current = assign[dayIndex][mi]
  const base = scorePlan(assign, prefs, pantry)
  const options: (SwapOption & { score: number })[] = []
  for (const candidate of candidatesFor(meal, prefs)) {
    if (candidate === current) continue
    assign[dayIndex][mi] = candidate
    const s = scorePlan(assign, prefs, pantry)
    options.push({ recipe: candidate, score: s.score, costDelta: s.cost - base.cost, wasteDelta: s.wasteValue - base.wasteValue })
  }
  assign[dayIndex][mi] = current
  return options.sort((a, b) => a.score - b.score)
}

/** Share of a recipe's (non-staple) ingredients already in the pantry, 0..1. */
export function pantryMatch(recipe: Recipe, pantry: Pantry, isStaple: (id: string) => boolean): number {
  const relevant = recipe.ingredients.filter((ri) => !isStaple(ri.id))
  if (!relevant.length) return 0
  return relevant.filter((ri) => (pantry[ri.id] ?? 0) > 0).length / relevant.length
}

/**
 * Replace only the meals whose recipe no longer exists (deleted by the family, or removed in an update)
 * with the best-scoring alternative, leaving the rest of the week as it is.
 */
export function repairPlan(plan: Plan, prefs: Preferences, pantry: Pantry): Plan {
  let next = plan
  plan.days.forEach((day, di) => {
    for (const meal of MEAL_TYPES) {
      const pm = day.meals[meal]
      if (!pm || RECIPE_BY_ID[pm.recipeId]) continue
      const best = swapOptions(next, di, meal, prefs, pantry)[0]
      const days = next.days.map((d, i) => {
        if (i !== di) return d
        const meals = { ...d.meals }
        if (best) meals[meal] = { recipeId: best.recipe.id }
        else delete meals[meal]
        return { ...d, meals }
      })
      next = { ...next, days }
    }
  })
  return next
}
