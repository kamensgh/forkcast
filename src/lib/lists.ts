import { useSyncExternalStore } from 'react'
import { sharedStore } from './storage'
import { INGREDIENTS } from '../data/ingredients'
import { SUPERMARKET_BY_ID } from '../data/supermarkets'

// Shopping lists: each shop's "usual items", the lists the family creates, and share links.
// All on this device; a shared list travels inside its link.

/** Something the household usually buys at a given shop. */
export interface UsualItem {
  id: string
  name: string
  /** Set when it came from the app's food list, so it can be priced. */
  ingredientId?: string
  /** How many packs / items. */
  qty: number
}

export interface ListItem {
  key: string
  name: string
  /** e.g. "2 × 500 g", "×3". */
  detail?: string
  /** Estimated price at the list's shop, when known. */
  price?: number
  /** When bought, this much of this ingredient goes into the pantry. */
  add?: { id: string; qty: number }
  /** How many of this line to buy (default 1): multiplies its price and what goes into the pantry. */
  qty?: number
  done: boolean
}

export interface ShoppingList {
  id: string
  store: string
  createdAt: string
  items: ListItem[]
  /** The plan's budget when the list was made, so the list is always judged against the plan it was for. */
  budget?: number
}

interface ListsData {
  usual: Record<string, UsualItem[]>
  lists: ShoppingList[]
}

const store = sharedStore<ListsData>('lists', { usual: {}, lists: [] })
const normalise = (d: Partial<ListsData> | undefined): ListsData => ({ usual: d?.usual ?? {}, lists: d?.lists ?? [] })
let data = normalise(store.get())
const listeners = new Set<() => void>()
store.subscribe(() => {
  data = normalise(store.get())
  listeners.forEach((l) => l())
})

function write(next: ListsData) {
  store.set(next)
}

export function useLists(): ListsData {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => data,
  )
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

// ── Usual items per shop ──
export function addUsual(store: string, item: Omit<UsualItem, 'id'>): UsualItem {
  const existing = (data.usual[store] ?? []).find((u) => (item.ingredientId ? u.ingredientId === item.ingredientId : u.name.toLowerCase() === item.name.toLowerCase()))
  if (existing) return existing
  const added = { ...item, id: uid() }
  write({ ...data, usual: { ...data.usual, [store]: [...(data.usual[store] ?? []), added] } })
  return added
}

export function updateUsual(store: string, id: string, patch: Partial<UsualItem>) {
  write({ ...data, usual: { ...data.usual, [store]: (data.usual[store] ?? []).map((u) => (u.id === id ? { ...u, ...patch } : u)) } })
}

export function removeUsual(store: string, id: string) {
  write({ ...data, usual: { ...data.usual, [store]: (data.usual[store] ?? []).filter((u) => u.id !== id) } })
}

// ── Created lists ──
export function createList(store: string, items: Omit<ListItem, 'done'>[], budget?: number): ShoppingList {
  const list: ShoppingList = {
    id: uid(),
    store,
    createdAt: new Date().toISOString(),
    items: items.map((i) => ({ ...i, done: false })),
    ...(budget !== undefined && { budget: Math.round(budget * 100) / 100 }),
  }
  write({ ...data, lists: [list, ...data.lists] })
  return list
}

export function saveList(list: ShoppingList) {
  const exists = data.lists.some((l) => l.id === list.id)
  write({ ...data, lists: exists ? data.lists.map((l) => (l.id === list.id ? list : l)) : [list, ...data.lists] })
}

export function deleteList(id: string) {
  write({ ...data, lists: data.lists.filter((l) => l.id !== id) })
}

// ── Share links ──
// The list rides in the URL *hash* (after #), which browsers never send to the server.
type Packed = { v: 1; id: string; s: string; c: string; i: [string, string?, number?][] }

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

export function shareUrl(list: ShoppingList, origin = location.origin + location.pathname): string {
  const packed: Packed = {
    v: 1,
    id: list.id,
    s: list.store,
    c: list.createdAt,
    i: list.items.map((i) => {
      // The quantity travels in the detail, and the price is for the whole line.
      const detail = [(i.qty ?? 1) > 1 ? `buy ${i.qty}` : '', i.detail ?? ''].filter(Boolean).join(' · ')
      const price = itemPrice(i, list.store)
      const row: [string, string?, number?] = [i.name]
      if (detail || price !== undefined) row.push(detail)
      if (price !== undefined) row.push(Math.round(price * 100) / 100)
      return row
    }),
  }
  return `${origin}#list=${toBase64Url(JSON.stringify(packed))}`
}

/** Reads a shared list from a link's hash ("#list=…"), or null if there isn't a valid one. */
export function listFromHash(hash: string): ShoppingList | null {
  const m = hash.match(/^#list=([A-Za-z0-9_-]+)$/)
  if (!m) return null
  try {
    const p = JSON.parse(fromBase64Url(m[1])) as Packed
    if (p.v !== 1 || !Array.isArray(p.i)) return null
    return {
      id: String(p.id),
      store: String(p.s),
      createdAt: String(p.c),
      items: p.i.map(([name, detail, price], n) => ({ key: `s${n}`, name: String(name), detail: detail || undefined, price: typeof price === 'number' ? price : undefined, done: false })),
    }
  } catch {
    return null
  }
}

export function listAsText(list: ShoppingList, storeName: string): string {
  const total = list.items.reduce((s, i) => s + (itemPrice(i, list.store) ?? 0), 0)
  const lines = [`${storeName} shopping list (${list.items.length} items${total ? `, about £${total.toFixed(2)}` : ''})`, '']
  for (const i of list.items) lines.push(`${i.done ? '✓' : '☐'} ${(i.qty ?? 1) > 1 ? `${i.qty} × ` : ''}${i.name}${i.detail ? ` (${i.detail})` : ''}`)
  return lines.join('\n')
}

/** An item's price at the list's shop. Items added before they were priced get one worked out from the food. */
export function itemPrice(i: ListItem, storeId: string): number | undefined {
  const times = i.qty ?? 1
  if (i.price !== undefined) return i.price * times
  const ing = i.add ? INGREDIENTS[i.add.id] : undefined
  return ing ? ing.packPrice * (SUPERMARKET_BY_ID[storeId]?.priceIndex ?? 1) * Math.max(1, Math.round(i.add!.qty / ing.packSize)) * times : undefined
}

/** The budget a list is measured against: the one saved with it, or (for lists made before that) the weekly budget. */
export const listBudget = (list: ShoppingList, weekly: number) => list.budget ?? weekly
