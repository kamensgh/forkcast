import { useState } from 'react'
import { shareOrCopy } from '../lib/share'
import { createHousehold, inviteLink, joinHousehold, leaveHousehold, parseCode, pull, useSync, type SyncStatus } from '../lib/sync'

const STATUS: Record<SyncStatus, string> = {
  off: '',
  syncing: 'Syncing…',
  ok: 'Up to date',
  offline: "Offline: changes will send when you're back online",
  'no-db': "Family sync isn't switched on for this site yet",
  gone: 'This household no longer exists',
}

const ago = (t?: number) => {
  if (!t) return ''
  const s = Math.round((Date.now() - t) / 1000)
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** Share one plan, pantry and set of shopping lists across the family's phones. */
export function FamilyCard({ startInJoin = false }: { startInJoin?: boolean }) {
  const { household, status, lastSync } = useSync()
  const [joinFrom] = useState(() => parseCode(location.hash.startsWith('#join=') ? location.hash : ''))
  const [mode, setMode] = useState<'idle' | 'join' | 'confirm-leave'>(joinFrom || startInJoin ? 'join' : 'idle')
  const [code, setCode] = useState(joinFrom ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const clearHash = () => location.hash.startsWith('#join=') && history.replaceState(null, '', location.pathname)

  if (household) {
    return (
      <div className="card family-card">
        <div className="section-row">
          <h3>👨‍👩‍👧‍👦 Family sync is on</h3>
          <span className={`sync-dot sync-${status}`} aria-hidden />
        </div>
        <p className="fine">
          {STATUS[status]}
          {status === 'ok' && lastSync ? ` · ${ago(lastSync)}` : ''}. Plan, pantry, shopping lists, your recipes and settings are shared with everyone who joins.
        </p>
        <div className="row-actions wrap">
          <button
            className="btn btn-primary"
            onClick={async () => {
              const copied = await shareOrCopy({ title: 'Join our Forkcast', text: 'Join our family meal plan and shopping lists on Forkcast:', url: inviteLink(household.code) })
              if (copied) setMsg('Invite link copied ✓')
            }}
          >
            Invite family
          </button>
          <button className="btn btn-secondary" onClick={() => pull()}>
            ↻ Sync now
          </button>
        </div>
        {msg && <div className="toast-inline">{msg}</div>}
        <details className="fine">
          <summary>Household code</summary>
          <code className="hh-code">{household.code}</code>
          <p>Anyone with this code or the invite link can see and change your family's plan and lists, so only share it with family.</p>
        </details>
        {mode === 'confirm-leave' ? (
          <div className="row-actions">
            <button
              className="btn btn-fav"
              onClick={() => {
                leaveHousehold()
                setMode('idle')
              }}
            >
              Stop syncing this phone
            </button>
            <button className="btn btn-ghost" onClick={() => setMode('idle')}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="link danger" onClick={() => setMode('confirm-leave')}>
            Leave household
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="card family-card">
      <h3>👨‍👩‍👧‍👦 Family sync</h3>
      <p className="fine">Share one plan, pantry and set of shopping lists across everyone's phones. When someone ticks something off in the shop, it updates for everyone.</p>
      {mode === 'join' ? (
        <>
          <input className="input" placeholder="Paste the invite link or code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Household code" />
          <p className="fine">Joining replaces this phone's plan, pantry, lists and recipes with the family's.</p>
          <div className="row-actions">
            <button
              className="btn btn-primary"
              disabled={!parseCode(code) || busy}
              onClick={async () => {
                setBusy(true)
                const r = await joinHousehold(parseCode(code)!)
                setBusy(false)
                if (r === 'ok') {
                  clearHash()
                  setMode('idle')
                } else setMsg(r === 'gone' ? "We couldn't find that household. Check the code." : STATUS[r])
              }}
            >
              {busy ? 'Joining…' : 'Join household'}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                clearHash()
                setMode('idle')
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className="row-actions wrap">
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const r = await createHousehold()
              setBusy(false)
              if (r !== 'ok') setMsg(STATUS[r])
            }}
          >
            {busy ? 'Starting…' : 'Start a family household'}
          </button>
          <button className="btn btn-secondary" onClick={() => setMode('join')}>
            I have an invite
          </button>
        </div>
      )}
      {msg && <div className="warn">{msg}</div>}
    </div>
  )
}
