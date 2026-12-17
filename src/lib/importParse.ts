// Turning a web page or a social-media caption into a recipe. Pure functions shared by the
// server function (api/import.ts) and the tests; no network or browser APIs here.
import { INGREDIENT_LIST } from '../data/ingredients.js'
import type { Aisle, Flag, MealType, Unit } from '../types'

export type Platform = 'tiktok' | 'instagram' | 'youtube' | 'facebook' | 'pinterest' | 'x' | 'web'

export function platformOf(url: URL): Platform {
  const h = url.hostname.replace(/^www\.|^m\./, '')
  if (/(^|\.)tiktok\.com$/.test(h)) return 'tiktok'
  if (/(^|\.)instagram\.com$/.test(h) || h === 'instagr.am') return 'instagram'
  if (/(^|\.)youtube\.com$/.test(h) || h === 'youtu.be') return 'youtube'
  if (/(^|\.)facebook\.com$/.test(h) || h === 'fb.watch') return 'facebook'
  if (/(^|\.)pinterest\.(com|co\.uk)$/.test(h) || h === 'pin.it') return 'pinterest'
  if (h === 'x.com' || h === 'twitter.com') return 'x'
  return 'web'
}

/** Refuse anything that isn't a public http(s) address (no localhost or private networks). */
export function isPublicUrl(raw: string): URL | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null
  const h = url.hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return null
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number)
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224) return null
  }
  if (h.startsWith('[')) return null // IPv6 literals
  return url
}

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')

function meta(html: string, prop: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, 'i')
  const tag = html.match(re)?.[0]
  const content = tag?.match(/content=["']([^"']*)["']/i)?.[1]
  return content ? decode(content) : undefined
}

/** A schema.org Recipe, as most recipe websites publish it for Google. */
export interface JsonLdRecipe {
  name?: string
  recipeIngredient?: string[]
  recipeInstructions?: unknown
  recipeYield?: unknown
  totalTime?: string
  cookTime?: string
  prepTime?: string
  nutrition?: { calories?: string; proteinContent?: string }
  image?: unknown
}

function findRecipe(node: unknown): JsonLdRecipe | undefined {
  if (!node || typeof node !== 'object') return undefined
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n)
      if (r) return r
    }
    return undefined
  }
  const o = node as Record<string, unknown>
  const type = o['@type']
  if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) return o as JsonLdRecipe
  return findRecipe(o['@graph']) ?? findRecipe(o.mainEntity)
}

export interface PageInfo {
  title?: string
  description?: string
  image?: string
  recipe?: JsonLdRecipe
  /** Readable page text, trimmed, for when there's no structured recipe. */
  text: string
}

export function readPage(html: string): PageInfo {
  let recipe: JsonLdRecipe | undefined
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      recipe = findRecipe(JSON.parse(m[1].trim()))
    } catch {
      /* some sites publish broken JSON-LD */
    }
    if (recipe) break
  }
  const text = decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 12000)
  return {
    title: meta(html, 'og:title') ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim(),
    description: meta(html, 'og:description') ?? meta(html, 'description'),
    image: meta(html, 'og:image'),
    recipe,
    text,
  }
}

/** YouTube keeps the full video description in a JSON blob inside the page. */
export function youtubeDescription(html: string): string | undefined {
  const m = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)
  if (!m) return undefined
  try {
    return JSON.parse(`"${m[1]}"`) as string
  } catch {
    return undefined
  }
}

const isoMinutes = (iso?: string) => {
  const m = iso?.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/)
  return m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0
}

/** Flatten a JSON-LD recipe into plain text for the model (and the fallback parser). */
export function recipeText(r: JsonLdRecipe): string {
  const steps: string[] = []
  const walk = (x: unknown) => {
    if (!x) return
    if (typeof x === 'string') steps.push(x)
    else if (Array.isArray(x)) x.forEach(walk)
    else if (typeof x === 'object') {
      const o = x as Record<string, unknown>
      if (o.itemListElement) walk(o.itemListElement)
      else if (typeof o.text === 'string') steps.push(o.text)
    }
  }
  walk(r.recipeInstructions)
  const minutes = isoMinutes(r.totalTime) || isoMinutes(r.cookTime) + isoMinutes(r.prepTime)
  return [
    `Title: ${r.name ?? ''}`,
    r.recipeYield ? `Serves: ${String(Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield)}` : '',
    minutes ? `Total time: ${minutes} minutes` : '',
    r.nutrition?.calories ? `Calories per serving: ${r.nutrition.calories}` : '',
    r.nutrition?.proteinContent ? `Protein per serving: ${r.nutrition.proteinContent}` : '',
    'Ingredients:',
    ...(r.recipeIngredient ?? []).map((i) => `- ${decode(i)}`),
    'Method:',
    ...steps.map((s, n) => `${n + 1}. ${decode(s.replace(/<[^>]+>/g, ''))}`),
  ]
    .filter(Boolean)
    .join('\n')
}

// ── What the model returns, and checking it ──

export interface ImportedIngredient {
  /** An id from our food list, when it matches one. */
  id?: string
  name: string
  qty: number
  /** For foods not in our list: enough to add them as a new food. */
  newFood?: { aisle: Aisle; unit: Unit; packSize: number; packPrice: number; flags: Flag[] }
}

export interface ImportedRecipe {
  name: string
  emoji: string
  meal: MealType
  cuisine: string
  minutes: number
  servings: number
  kcal: number
  protein: number
  ingredients: ImportedIngredient[]
  steps: string[]
}

export function catalogue(): string {
  return INGREDIENT_LIST.filter((i) => !i.id.startsWith('food-')).map((i) => `${i.id}|${i.name}|${i.unit}`).join('\n')
}

export const SYSTEM_PROMPT = `You turn recipes from websites and social-media captions into structured recipes for a UK family meal-planning app.
Reply with ONE JSON object only, no prose, matching:
{"name":string,"emoji":string,"meal":"breakfast"|"lunch"|"dinner","cuisine":string,"minutes":number,"servings":number,"kcal":number,"protein":number,
 "ingredients":[{"id"?:string,"name":string,"qty":number,"newFood"?:{"aisle":"Fruit & Veg"|"Meat & Fish"|"Dairy, Eggs & Chilled"|"Bakery"|"Cupboard"|"Frozen"|"Herbs & Spices","unit":"g"|"ml"|"pc","packSize":number,"packPrice":number,"flags":("meat"|"fish"|"dairy"|"egg"|"gluten"|"nuts"|"honey")[]}}],
 "steps":string[]}
Rules:
- Match each ingredient to the closest food in the CATALOGUE (format id|name|unit) and give its "id"; "qty" is in THAT food's unit (g, ml, pc, slice or clove), converted from cups/spoons/lbs etc. for the whole recipe.
- Only if nothing in the catalogue is close, leave out "id" and give "newFood" with a typical UK supermarket pack size and price in GBP.
- Small seasonings (salt, pepper, oil, stock cubes, spices) should still be listed and matched.
- "kcal" and "protein" (grams) are PER SERVING; estimate sensibly if not given. "minutes" is total time. Default servings to 4 if unknown.
- "steps" are short, clear instructions in British English, keeping any times (e.g. "Simmer for 20 minutes"). Write steps yourself if the source only shows them in the video.
- Pick a fitting food emoji. "cuisine" is e.g. Ghanaian, Nigerian, Italian, British.
- If the text contains no recipe at all, reply {"error":"no recipe"}.`

const AISLES: Aisle[] = ['Fruit & Veg', 'Meat & Fish', 'Dairy, Eggs & Chilled', 'Bakery', 'Cupboard', 'Frozen', 'Herbs & Spices']
const FLAGS: Flag[] = ['meat', 'fish', 'dairy', 'egg', 'gluten', 'nuts', 'honey']

/** Read the model's reply, keeping only well-formed parts. Throws if there's no usable recipe. */
export function parseModelReply(reply: string): ImportedRecipe {
  const json = reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
  const o = JSON.parse(json) as Record<string, unknown>
  if (o.error) throw new Error(String(o.error))
  const ids = new Set(INGREDIENT_LIST.map((i) => i.id))
  const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : d)
  const ingredients: ImportedIngredient[] = []
  for (const raw of Array.isArray(o.ingredients) ? o.ingredients : []) {
    const i = raw as Record<string, unknown>
    const name = String(i.name ?? '').trim()
    const qty = num(i.qty, 0)
    if (!name || !qty) continue
    if (typeof i.id === 'string' && ids.has(i.id)) {
      ingredients.push({ id: i.id, name, qty })
      continue
    }
    const nf = (i.newFood ?? {}) as Record<string, unknown>
    const unit = (['g', 'ml', 'pc'] as Unit[]).includes(nf.unit as Unit) ? (nf.unit as Unit) : 'g'
    ingredients.push({
      name,
      qty,
      newFood: {
        aisle: AISLES.includes(nf.aisle as Aisle) ? (nf.aisle as Aisle) : 'Cupboard',
        unit,
        packSize: num(nf.packSize, unit === 'pc' ? 1 : 500),
        packPrice: num(nf.packPrice, 2),
        flags: Array.isArray(nf.flags) ? (nf.flags as Flag[]).filter((f) => FLAGS.includes(f)) : [],
      },
    })
  }
  const meal = (['breakfast', 'lunch', 'dinner'] as MealType[]).includes(o.meal as MealType) ? (o.meal as MealType) : 'dinner'
  const recipe: ImportedRecipe = {
    name: String(o.name ?? '').trim().slice(0, 80) || 'Imported recipe',
    emoji: typeof o.emoji === 'string' && o.emoji.length <= 8 ? o.emoji : '🍲',
    meal,
    cuisine: String(o.cuisine ?? 'Home').slice(0, 30),
    minutes: Math.round(num(o.minutes, 45)),
    servings: Math.min(12, Math.max(1, Math.round(num(o.servings, 4)))),
    kcal: Math.round(num(o.kcal, 600)),
    protein: Math.round(num(o.protein, 20)),
    ingredients,
    steps: (Array.isArray(o.steps) ? o.steps : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 30),
  }
  if (!recipe.ingredients.length) throw new Error('no ingredients')
  return recipe
}
