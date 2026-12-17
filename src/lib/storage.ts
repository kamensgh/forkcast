import { useCallback, useSyncExternalStore } from 'react'

// One shared store for everything the app saves. Every screen reading a key sees the same value,
// changes are saved to this device (localStorage), and family sync can watch and replace them.
const PREFIX = 'larder:'
const cache = new Map<string, unknown>()
const keyListeners = new Map<string, Set<() => void>>()
const changeListeners = new Set<(key: string) => void>()

function load(key: string, initial: unknown): unknown {
  if (cache.has(key)) return cache.get(key)
  let value = initial
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw) value = JSON.parse(raw)
  } catch {
    /* no storage (tests) or bad JSON */
  }
  cache.set(key, value)
  return value
}

export function getStored<T>(key: string, initial: T): T {
  return load(key, initial) as T
}

/** Save a value. `fromSync` marks changes that came from another family phone, so they aren't sent back. */
export function setStored<T>(key: string, value: T, opts: { fromSync?: boolean; strict?: boolean } = {}): boolean {
  let ok = true
  try {
    if (value === undefined || value === null) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    ok = false // storage full: keep it in memory for now, unless the caller wants all-or-nothing
    if (opts.strict) return false
  }
  cache.set(key, value)
  keyListeners.get(key)?.forEach((l) => l())
  if (!opts.fromSync) changeListeners.forEach((l) => l(key))
  return ok
}

export function subscribeKey(key: string, fn: () => void): () => void {
  const set = keyListeners.get(key) ?? new Set()
  set.add(fn)
  keyListeners.set(key, set)
  return () => set.delete(fn)
}

/** Called after every change made on this phone (used by family sync). */
export function onLocalChange(fn: (key: string) => void): () => void {
  changeListeners.add(fn)
  return () => changeListeners.delete(fn)
}

/** useState that persists to this device and is shared by every screen. */
export function useStored<T>(key: string, initial: T) {
  const value = useSyncExternalStore(
    useCallback((l: () => void) => subscribeKey(key, l), [key]),
    () => load(key, initial) as T,
  )
  const set = useCallback((next: T | ((prev: T) => T)) => {
    const prev = load(key, initial) as T
    setStored(key, typeof next === 'function' ? (next as (p: T) => T)(prev) : next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `initial` is only a fallback for a missing key
  }, [key])
  return [value, set] as const
}

/** Small JSON-backed store for a non-React module (custom recipes, lists, photos). */
export function sharedStore<T>(key: string, initial: T) {
  return {
    get: () => getStored(key, initial),
    set: (v: T, strict = false) => setStored(key, v, { strict }),
    subscribe: (fn: () => void) => subscribeKey(key, fn),
  }
}

// Another browser tab changed something: pick it up.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key?.startsWith(PREFIX)) return
    const key = e.key.slice(PREFIX.length)
    try {
      cache.set(key, e.newValue ? JSON.parse(e.newValue) : undefined)
    } catch {
      return
    }
    keyListeners.get(key)?.forEach((l) => l())
  })
}

export function clearAll() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX))
    .forEach((k) => localStorage.removeItem(k))
  cache.clear()
}
