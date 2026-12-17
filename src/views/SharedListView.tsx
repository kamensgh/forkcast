import { useState } from 'react'
import { ExternalLink } from '../components/ExternalLink'
import { shareOrCopy } from '../lib/share'
import { SUPERMARKET_BY_ID } from '../data/supermarkets'
import { itemPrice, saveList, uid, type ShoppingList } from '../lib/lists'
import { gbp } from '../lib/shopping'
import { useStored } from '../lib/storage'
import { StoreLogo } from '../components/StoreLogo'

/**
 * What someone sees when they open a shared list link. No sign-up and no plan needed:
 * they tick items off (remembered on their phone), then tell the sender they're done.
 */
export function SharedListView({ list, onLeave }: { list: ShoppingList; onLeave: () => void }) {
  const [ticks, setTicks] = useStored<Record<string, Record<string, boolean>>>('sharedTicks', {})
  const [note, setNote] = useState<string | null>(null)
  const mine = ticks[list.id] ?? {}
  const store = SUPERMARKET_BY_ID[list.store]
  const storeName = store?.name ?? 'the shop'
  const got = list.items.filter((i) => mine[i.key])
  const missing = list.items.filter((i) => !mine[i.key])
  const total = list.items.reduce((s, i) => s + (itemPrice(i, list.store) ?? 0), 0)
  const allDone = missing.length === 0 && list.items.length > 0

  const tell = async () => {
    const text = allDone
      ? `Got everything on the ${storeName} list ✓ (${list.items.length}/${list.items.length})`
      : `${storeName} list: got ${got.length} of ${list.items.length}. Still missing:\n${missing.map((i) => `• ${i.name}`).join('\n')}`
    if (await shareOrCopy({ title: 'Shopping update', text })) {
      setNote('Copied. Paste it into your chat ✓')
      setTimeout(() => setNote(null), 2500)
    }
  }

  return (
    <div className="app">
      <div className="view shared-view">
        <div className="brand">forkcast</div>
        <header className="list-head" style={{ ['--store' as string]: store?.color }}>
          <StoreLogo store={store} size={26} />
          <div>
            <div className="eyebrow">Shared shopping list</div>
            <h1>{storeName}</h1>
            <div className="fine">
              {got.length} of {list.items.length} got{total > 0 && ` · about ${gbp(total)}`}
            </div>
          </div>
        </header>
        <div className="meter">
          <div style={{ width: `${list.items.length ? (got.length / list.items.length) * 100 : 0}%` }} />
        </div>

        {allDone && <div className="card done-banner">🎉 That's everything! Let them know you've got it all.</div>}

        <ul className="shop-list big-ticks">
          {list.items.map((i) => {
            const on = !!mine[i.key]
            return (
              <li key={i.key} className={on ? 'done' : ''}>
                <label>
                  <input type="checkbox" checked={on} onChange={() => setTicks({ ...ticks, [list.id]: { ...mine, [i.key]: !on } })} />
                  <span className="shop-name">
                    <strong>{i.name}</strong>
                    {i.detail && <span className="fine">{i.detail}</span>}
                  </span>
                </label>
                {(i.qty ?? 1) > 1 && <span className="fine">×{i.qty}</span>}
                {itemPrice(i, list.store) !== undefined && <span className="price">{gbp(itemPrice(i, list.store)!)}</span>}
                {store?.search && (
                  <ExternalLink className="icon-btn" href={store.search(i.name)} aria-label={`Find ${i.name} at ${storeName}`}>
                    ↗
                  </ExternalLink>
                )}
              </li>
            )
          })}
        </ul>

        <div className="sticky-apply">
          <button className="btn btn-primary btn-lg btn-block" onClick={tell}>
            {allDone ? '✓ Tell them I got everything' : `Send update (${got.length}/${list.items.length})`}
          </button>
        </div>
        {note && <div className="toast-inline center">{note}</div>}

        <div className="row-actions shared-foot">
          <button
            className="link"
            onClick={() => {
              saveList({ ...list, id: uid(), items: list.items.map((i) => ({ ...i, done: !!mine[i.key] })) })
              onLeave()
            }}
          >
            Save to my own Forkcast lists
          </button>
        </div>
        <p className="fine center">Your ticks are saved on this phone only.</p>
      </div>
    </div>
  )
}
