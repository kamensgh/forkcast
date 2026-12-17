import { useSyncExternalStore } from 'react'
import { RECIPE_BY_ID, RECIPES } from '../data/recipes'
import type { MealType, Preferences, Recipe } from '../types'
import { sharedStore } from './storage'

export interface Cuisine {
  id: string
  name: string
  /** A few example dishes, shown under the name. */
  blurb?: string
  /** Recipe whose photo stands for the cuisine. */
  cover?: string
  /** Recipe `cuisine` labels that belong here (lower case). */
  match?: string[]
  /** Made by the family in Settings. */
  custom?: boolean
}

// Each recipe has a free-text cuisine label ("Chinese", "Greek"…). These group the labels into
// the categories people pick from. Labels nobody claims land in "Everyday".
export const BUILT_IN_CUISINES: Cuisine[] = [
  { id: 'ghanaian', name: 'Ghanaian', blurb: 'Jollof · Waakye · Banku · Fufu', cover: 'jollof-chicken', match: ['ghanaian', 'ghana'] },
  { id: 'italian', name: 'Italian', blurb: 'Pasta · Alfredo · Bolognese', cover: 'spag-bol', match: ['italian'] },
  {
    id: 'asian',
    name: 'Asian',
    blurb: 'Stir-fry · Noodles · Ramen',
    cover: 'beef-noodles',
    match: ['asian', 'chinese', 'japanese', 'thai', 'korean', 'vietnamese', 'indian'],
  },
  { id: 'mexican', name: 'Mexican', blurb: 'Burritos · Burrito bowls', cover: 'beef-burrito', match: ['mexican', 'tex-mex'] },
  { id: 'british', name: 'British', blurb: 'Jacket potatoes · Stew & mash', cover: 'beef-stew-mash', match: ['british', 'english', 'scottish', 'irish'] },
  { id: 'american', name: 'American', blurb: 'Burgers · Pancakes', cover: 'beef-burger', match: ['american'] },
  {
    id: 'mediterranean',
    name: 'Mediterranean',
    blurb: 'Peri-peri chicken · Feta · Greek yogurt',
    cover: 'chicken-chips',
    match: ['mediterranean', 'greek', 'portuguese', 'spanish', 'turkish', 'lebanese', 'middle eastern'],
  },
  { id: 'everyday', name: 'Everyday', blurb: 'Smoothies · Wraps · Avocado toast', cover: 'avo-egg-toast', match: ['modern', 'home', 'everyday'] },
]
const FALLBACK = 'everyday'

export interface CuisineData {
  /** Cuisines the family added. */
  custom: { id: string; name: string }[]
  /** recipe id → cuisine id, where the family moved a recipe. */
  assign: Record<string, string>
}

const store = sharedStore<CuisineData>('cuisines', { custom: [], assign: {} })

interface Snapshot extends CuisineData {
  list: Cuisine[]
}

let snap: Snapshot
let byId: Record<string, Cuisine> = {}
function rebuild() {
  const d = store.get()
  const custom = Array.isArray(d?.custom) ? d.custom : []
  const list = [...BUILT_IN_CUISINES, ...custom.map((c) => ({ ...c, custom: true }))]
  byId = Object.fromEntries(list.map((c) => [c.id, c]))
  snap = { custom, assign: d?.assign && typeof d.assign === 'object' ? d.assign : {}, list }
}
rebuild()
const listeners = new Set<() => void>()
store.subscribe(() => {
  rebuild()
  listeners.forEach((l) => l())
})

/** All cuisines, with the family's moves; re-renders when they change (here or on another family phone). */
export function useCuisines(): Snapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => snap,
  )
}

export const allCuisines = () => snap.list
export const cuisineById = (id: string): Cuisine | undefined => byId[id]

/** Where a recipe belongs going by its own label, ignoring moves. */
function usualCuisine(r: Recipe): string {
  const label = r.cuisine.trim().toLowerCase()
  const custom = snap.custom.find((c) => c.name.trim().toLowerCase() === label)
  if (custom) return custom.id
  return BUILT_IN_CUISINES.find((c) => c.match?.includes(label))?.id ?? FALLBACK
}

export function cuisineOf(r: Recipe): string {
  const moved = snap.assign[r.id]
  return moved && byId[moved] ? moved : usualCuisine(r)
}

export const isGhanaian = (r: Recipe) => cuisineOf(r) === 'ghanaian'

export function recipesIn(id: string, recipes: Recipe[] = RECIPES): Recipe[] {
  return recipes.filter((r) => cuisineOf(r) === id)
}

/** The recipe whose photo represents a cuisine. */
export function coverOf(c: Cuisine): Recipe | undefined {
  const pick = c.cover ? RECIPE_BY_ID[c.cover] : undefined
  return pick && cuisineOf(pick) === c.id ? pick : recipesIn(c.id)[0]
}

function write(next: CuisineData) {
  return store.set({ custom: next.custom, assign: next.assign }, true)
}

export function moveRecipe(recipeId: string, cuisineId: string) {
  const r = RECIPE_BY_ID[recipeId]
  if (!r) return
  const assign = { ...snap.assign }
  if (usualCuisine(r) === cuisineId) delete assign[recipeId]
  else assign[recipeId] = cuisineId
  write({ ...snap, assign })
}

/** Adds a cuisine (or finds one with that name). Returns its id, or null for an empty name. */
export function addCuisine(name: string): string | null {
  const clean = name.trim().slice(0, 30)
  if (!clean) return null
  const same = snap.list.find((c) => c.name.toLowerCase() === clean.toLowerCase())
  if (same) return same.id
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cuisine'
  const id = `c-${slug}-${Date.now().toString(36)}`
  write({ ...snap, custom: [...snap.custom, { id, name: clean }] })
  return id
}

export function renameCuisine(id: string, name: string) {
  const clean = name.trim().slice(0, 30)
  if (!clean) return
  write({ ...snap, custom: snap.custom.map((c) => (c.id === id ? { ...c, name: clean } : c)) })
}

/** Removes a family cuisine; its recipes go back to where they usually belong. */
export function removeCuisine(id: string) {
  const assign = Object.fromEntries(Object.entries(snap.assign).filter(([, c]) => c !== id))
  write({ custom: snap.custom.filter((c) => c.id !== id), assign })
}

/**
 * The cuisines the planner may use. Not chosen (or none ticked) means all of them.
 * Older settings said "Only Ghanaian" / "Only continental" with `ghanaShare` 1 / 0; those still apply.
 */
export function chosenCuisines(prefs: Pick<Preferences, 'cuisines' | 'ghanaShare'>): Set<string> {
  let ids = prefs.cuisines?.filter((id) => byId[id]) ?? []
  if (!ids.length) ids = snap.list.map((c) => c.id)
  if (prefs.ghanaShare === 1) return new Set(['ghanaian'])
  if (prefs.ghanaShare === 0) ids = ids.filter((id) => id !== 'ghanaian')
  return new Set(ids)
}

/** What the setup screen shows as ticked: like chosenCuisines, but an empty choice stays empty. */
export function pickedCuisines(prefs: Pick<Preferences, 'cuisines' | 'ghanaShare'>): Set<string> {
  return prefs.cuisines && prefs.cuisines.length === 0 ? new Set() : chosenCuisines(prefs)
}

/** How Ghanaian the week should be, when the family eats Ghanaian and other food. */
export function mixShare(prefs: Pick<Preferences, 'cuisines' | 'ghanaShare'>): number | undefined {
  const chosen = chosenCuisines(prefs)
  if (!chosen.has('ghanaian') || chosen.size < 2) return undefined
  const s = prefs.ghanaShare
  return s !== undefined && s > 0 && s < 1 ? s : undefined
}

/** Meals that would have fewer than two recipes in the chosen cuisines. */
export function thinMeals(chosen: Set<string>, meals: MealType[]): { meal: MealType; count: number }[] {
  return meals
    .map((meal) => ({ meal, count: RECIPES.filter((r) => r.meal === meal && chosen.has(cuisineOf(r))).length }))
    .filter((m) => m.count < 2)
}

/** How Ghanaian the week is when both kinds are picked. */
export const MIX_OPTIONS: { share: number; label: string; hint: string }[] = [
  { share: 0.75, label: 'Mostly Ghanaian', hint: 'About 3 in 4 meals Ghanaian' },
  { share: 0.5, label: 'Half and half', hint: 'An even mix' },
  { share: 0.25, label: 'Mostly other cuisines', hint: 'About 1 in 4 meals Ghanaian, often cheaper' },
]
