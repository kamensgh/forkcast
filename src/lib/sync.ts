import { useSyncExternalStore } from 'react'
import { getStored, onLocalChange, setStored } from './storage'

// Family sync. Every phone in the household keeps its own copy (so the app works offline),
// sends what changes here, and every few seconds fetches what changed on the other phones.
// Each saved thing (plan, pantry, lists…) is one unit: the most recent change to it wins.

export const SYNCED_KEYS = ['prefs', 'planPrefs', 'plan', 'pantry', 'checked', 'favourites', 'custom', 'lists', 'prepDone', 'cuisines', 'savedPlans'] as const
const SYNCED = new Set<string>(SYNCED_KEYS)
const POLL_MS = 10_000

export interface Household {
  code: string
  version: number
  joinedAt: string
}

export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'no-db' | 'gone'

interface SyncState {
  household: Household | null
  status: SyncStatus
  lastSync?: number
}

let state: SyncState = { household: getStored<Household | null>('household', null), status: 'off' }
const listeners = new Set<() => void>()
const update = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  if ('household' in patch) setStored('household', state.household)
  listeners.forEach((l) => l())
}

export function useSync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(bytes, (b) => abc[b % abc.length]).join('')
}

/** Accepts a bare code or an invite link (…#join=code). */
export function parseCode(input: string): string | null {
  const m = input.trim().toLowerCase().match(/(?:join=)?([a-z0-9]{20})\s*$/)
  return m ? m[1] : null
}

export const inviteLink = (code: string) => `${location.origin}/#join=${code}`

// Changes not yet sent survive closing the app (e.g. ticked off in a shop with no signal).
const pending = new Set<string>(getStored<string[]>('syncPending', []))
const savePending = () => setStored('syncPending', [...pending])
let pushTimer: number | undefined
let pushing: Promise<void> | null = null

async function api(method: 'GET' | 'POST', body?: unknown, query = ''): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(`/api/sync${query}`, method === 'POST' ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> }
}

function errorStatus(status: number, data: Record<string, unknown>): SyncStatus {
  if (data.error === 'no-db') return 'no-db'
  if (status === 404 && data.error === 'not-found') return 'gone'
  return 'offline'
}

async function push() {
  const hh = state.household
  if (!hh || !pending.size) return
  const keys = [...pending]
  pending.clear()
  savePending()
  const changes = Object.fromEntries(keys.map((k) => [k, getStored(k, null)]))
  try {
    const { status, data } = await api('POST', { h: hh.code, changes })
    if (status !== 200) {
      keys.forEach((k) => pending.add(k))
      savePending()
      update({ status: errorStatus(status, data) })
      return
    }
    update({ status: 'ok', lastSync: Date.now() })
  } catch {
    keys.forEach((k) => pending.add(k)) // offline: try again later
    savePending()
    update({ status: 'offline' })
  }
}

function schedulePush() {
  clearTimeout(pushTimer)
  pushTimer = window.setTimeout(() => {
    pushing = push().finally(() => (pushing = null))
  }, 700)
}

export async function pull(): Promise<void> {
  const hh = state.household
  if (!hh) return
  await pushing
  try {
    const { status, data } = await api('GET', undefined, `?h=${hh.code}&since=${hh.version}`)
    if (status !== 200) return update({ status: errorStatus(status, data) })
    const changes = (data.changes ?? {}) as Record<string, unknown>
    for (const [key, value] of Object.entries(changes)) {
      // Something changed here and hasn't been sent yet: keep ours, it's newer.
      if (SYNCED.has(key) && !pending.has(key)) setStored(key, value, { fromSync: true })
    }
    update({ household: { ...hh, version: Number(data.version) || hh.version }, status: 'ok', lastSync: Date.now() })
  } catch {
    update({ status: 'offline' })
  }
}

/** Start a household from this phone's data. */
export async function createHousehold(): Promise<SyncStatus> {
  const code = newCode()
  const changes = Object.fromEntries(SYNCED_KEYS.map((k) => [k, getStored(k, null)]).filter(([, v]) => v !== null))
  update({ status: 'syncing' })
  try {
    const { status, data } = await api('POST', { h: code, create: true, changes })
    if (status !== 200) {
      update({ status: errorStatus(status, data) })
      return errorStatus(status, data)
    }
    update({ household: { code, version: Number(data.version), joinedAt: new Date().toISOString() }, status: 'ok', lastSync: Date.now() })
    return 'ok'
  } catch {
    update({ status: 'offline' })
    return 'offline'
  }
}

/** Join a household: this phone's plan, pantry and lists are replaced by the family's. */
export async function joinHousehold(code: string): Promise<SyncStatus> {
  update({ status: 'syncing' })
  try {
    const { status, data } = await api('GET', undefined, `?h=${code}&since=0`)
    if (status !== 200) {
      update({ status: errorStatus(status, data) })
      return errorStatus(status, data)
    }
    pending.clear()
    savePending()
    for (const [key, value] of Object.entries((data.changes ?? {}) as Record<string, unknown>)) if (SYNCED.has(key)) setStored(key, value, { fromSync: true })
    update({ household: { code, version: Number(data.version), joinedAt: new Date().toISOString() }, status: 'ok', lastSync: Date.now() })
    return 'ok'
  } catch {
    update({ status: 'offline' })
    return 'offline'
  }
}

/** Stop syncing on this phone. Its data stays as it is now; the household carries on for everyone else. */
export function leaveHousehold() {
  pending.clear()
  savePending()
  update({ household: null, status: 'off' })
}

let started = false
/** Watch for changes and keep in step with the family. Call once at start-up. */
export function startSync() {
  if (started || typeof window === 'undefined') return
  started = true
  onLocalChange((key) => {
    if (!state.household || !SYNCED.has(key)) return
    pending.add(key)
    savePending()
    schedulePush()
  })
  const tick = () => document.visibilityState === 'visible' && pull()
  setInterval(tick, POLL_MS)
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('online', () => {
    if (pending.size) schedulePush()
    pull()
  })
  if (state.household) {
    if (pending.size) schedulePush()
    pull()
  }
}
