// Family sync: one shared copy of the household's data, addressed by a private household code.
//   GET  /api/sync?h=<code>&since=<n>   → { version, changes: { key: value } } for keys changed after version n
//   POST /api/sync { h, changes: { key: value }, create? } → { version }
// Stored in Redis (Upstash, from the Vercel Marketplace). Each key keeps the version it was last written at.

export const config = { maxDuration: 15 }

const KEYS = new Set(['prefs', 'planPrefs', 'plan', 'pantry', 'checked', 'favourites', 'custom', 'lists', 'prepDone', 'cuisines', 'savedPlans'])
const CODE = /^[a-z0-9]{20}$/
const TTL = 60 * 60 * 24 * 400 // a household untouched for 400 days is removed
const MAX_BODY = 3_000_000

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

function redisEnv() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  return url && token ? { url, token } : null
}

/** Run Redis commands in one round trip (Upstash REST pipeline). */
async function redis(cmds: (string | number)[][]): Promise<unknown[]> {
  const env = redisEnv()
  if (!env) throw new Error('no-db')
  const res = await fetch(`${env.url}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${env.token}` }, body: JSON.stringify(cmds) })
  if (!res.ok) throw new Error(`redis ${res.status}`)
  const out = (await res.json()) as { result?: unknown; error?: string }[]
  const err = out.find((o) => o.error)
  if (err) throw new Error(err.error)
  return out.map((o) => o.result)
}

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams
  const h = q.get('h') ?? ''
  const since = Number(q.get('since') ?? 0) || 0
  if (!CODE.test(h)) return json({ error: 'bad-code' }, 400)
  try {
    const [version, versions] = (await redis([
      ['GET', `hh:${h}:ver`],
      ['HGETALL', `hh:${h}:v`],
    ])) as [string | null, string[]]
    if (version === null) return json({ error: 'not-found' }, 404)
    // Report the newest version actually written (data is saved before its version), not the counter,
    // so a phone never skips a change that was still being saved.
    const changed: string[] = []
    let latest = since
    for (let i = 0; i < versions.length; i += 2) {
      const v = Number(versions[i + 1])
      if (v > since) changed.push(versions[i])
      latest = Math.max(latest, v)
    }
    const changes: Record<string, unknown> = {}
    if (changed.length) {
      const [values] = (await redis([['HMGET', `hh:${h}:d`, ...changed]])) as [(string | null)[]]
      changed.forEach((k, i) => values[i] !== null && (changes[k] = JSON.parse(values[i]!)))
    }
    return json({ version: latest, changes })
  } catch (e) {
    return json({ error: (e as Error).message === 'no-db' ? 'no-db' : 'unavailable' }, 503)
  }
}

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ error: 'too-big' }, 413)
  let body: { h?: string; changes?: Record<string, unknown>; create?: boolean }
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'bad-json' }, 400)
  }
  const h = body.h ?? ''
  if (!CODE.test(h)) return json({ error: 'bad-code' }, 400)
  const entries = Object.entries(body.changes ?? {}).filter(([k]) => KEYS.has(k))
  try {
    if (body.create) {
      const [made] = (await redis([['SET', `hh:${h}:ver`, 0, 'NX', 'EX', TTL]])) as [string | null]
      if (made !== 'OK') return json({ error: 'exists' }, 409)
    } else {
      const [exists] = (await redis([['EXISTS', `hh:${h}:ver`]])) as [number]
      if (!exists) return json({ error: 'not-found' }, 404)
    }
    if (!entries.length) {
      const [v] = (await redis([['GET', `hh:${h}:ver`]])) as [string]
      return json({ version: Number(v) })
    }
    const [version] = (await redis([['INCR', `hh:${h}:ver`]])) as [number]
    const data: (string | number)[] = ['HSET', `hh:${h}:d`]
    const vers: (string | number)[] = ['HSET', `hh:${h}:v`]
    for (const [k, v] of entries) {
      data.push(k, JSON.stringify(v))
      vers.push(k, version)
    }
    await redis([data, vers, ['EXPIRE', `hh:${h}:ver`, TTL], ['EXPIRE', `hh:${h}:d`, TTL], ['EXPIRE', `hh:${h}:v`, TTL]])
    return json({ version })
  } catch (e) {
    return json({ error: (e as Error).message === 'no-db' ? 'no-db' : 'unavailable' }, 503)
  }
}
