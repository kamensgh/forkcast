import { useState } from 'react'
import { INGREDIENTS } from '../data/ingredients'
import { SUPERMARKET_BY_ID } from '../data/supermarkets'
import { addUsual, deleteList, itemPrice, listBudget, listAsText, saveList, shareUrl, uid, useLists } from '../lib/lists'
import { addToPantry } from '../lib/pantryOps'
import { shareOrCopy } from '../lib/share'
import { formatQty, gbp } from '../lib/shopping'
import type { ListItem } from '../lib/lists'
import { ExternalLink } from './ExternalLink'
import { ItemSearch } from './ItemSearch'
import { Sheet } from './ui'
import { StoreLogo } from './StoreLogo'

/** A created shopping list: tick things off, shop online item by item, or share it. */
export function ShoppingListSheet({ listId, onClose, weeklyBudget }: { listId: string; onClose: () => void; /** For lists made before they saved their own budget. */ weeklyBudget: number }) {
  const { lists } = useLists()
  const list = lists.find((l) => l.id === listId)
  const [guided, setGuided] = useState<number | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  if (!list) return null
  const store = SUPERMARKET_BY_ID[list.store]
  const storeName = store?.name ?? 'Shop'
  const priceOf = (i: ListItem) => itemPrice(i, list.store)
  /** Buy more or fewer of a line. Already ticked off? The pantry gets the difference too. */
  const setQty = (i: ListItem, qty: number) => {
    if (i.done && i.add) addToPantry(i.add.id, i.add.qty * (qty - (i.qty ?? 1)))
    saveList({ ...list, items: list.items.map((x) => (x.key === i.key ? { ...x, qty } : x)) })
  }
  const done = list.items.filter((i) => i.done).length
  const total = list.items.reduce((s, i) => s + (priceOf(i) ?? 0), 0)
  const toggle = (key: string) => {
    const item = list.items.find((i) => i.key === key)
    // Bought food goes into the pantry (and comes back out if un-ticked).
    if (item?.add) addToPantry(item.add.id, (item.done ? -item.add.qty : item.add.qty) * (item.qty ?? 1))
    saveList({ ...list, items: list.items.map((i) => (i.key === key ? { ...i, done: !i.done } : i)) })
  }
  const flash = (msg: string) => {
    setCopied(msg)
    setTimeout(() => setCopied(null), 2500)
  }

  const shareLink = async () => {
    const url = shareUrl(list)
    if (await shareOrCopy({ title: `${storeName} shopping list`, text: `Here's the ${storeName} shopping list (${list.items.length} items). Tick things off as you go:`, url }))
      flash('Link copied ✓')
  }
  const shareText = async () => {
    if (await shareOrCopy({ title: `${storeName} shopping list`, text: listAsText(list, storeName) })) flash('List copied ✓')
  }

  // ── Guided online shop: one item at a time on the shop's own website ──
  const pending = list.items.filter((i) => !i.done)
  if (guided !== null) {
    const item = pending[guided]
    return (
      <Sheet open onClose={() => setGuided(null)} title={`Shop online at ${storeName}`}>
        <div className="sheet-body guided">
          <div className="eyebrow">
            Shopping online at {storeName} · {done}/{list.items.length} in basket
          </div>
          {item ? (
            <>
              <div className="guided-item">
                <div className="fine">
                  Item {done + guided + 1} of {list.items.length}
                </div>
                <h2>{item.name}</h2>
                {item.detail && <div className="fine">{item.detail}</div>}
              </div>
              {store?.search && (
                <ExternalLink className="btn btn-secondary btn-lg" href={store.search(item.name)}>
                  Find on {storeName} ↗
                </ExternalLink>
              )}
              <p className="fine">Add it to your basket on the {storeName} site, then come back here.</p>
              <div className="row-actions">
                <button className="btn btn-primary btn-lg grow" onClick={() => toggle(item.key)}>
                  ✓ Added, next
                </button>
                <button className="btn btn-ghost" onClick={() => setGuided(guided + 1)}>
                  Skip
                </button>
              </div>
            </>
          ) : (
            <div className="guided-item">
              <h2>{pending.length ? 'You skipped a few' : 'All in your basket 🎉'}</h2>
              <p className="fine">
                {pending.length ? `${pending.length} item${pending.length === 1 ? '' : 's'} still not added.` : `Go to ${storeName} to choose a delivery slot, check out and pay.`}
              </p>
              <div className="row-actions">
                {pending.length > 0 && (
                  <button className="btn btn-secondary" onClick={() => setGuided(0)}>
                    Go through skipped
                  </button>
                )}
                <button className="btn btn-primary" onClick={() => setGuided(null)}>
                  Back to list
                </button>
              </div>
            </div>
          )}
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet open onClose={onClose} title={`${storeName} shopping list`}>
      <div className="sheet-body">
        <div className="list-head" style={{ ['--store' as string]: store?.color }}>
          <StoreLogo store={store} size={26} />
          <div>
            <h2>{storeName} list</h2>
            <div className="fine">
              {done} of {list.items.length} got{total > 0 && ` · about ${gbp(total)}`}
              {total > listBudget(list, weeklyBudget) && (
                <span className="warn">
                  {' '}
                  · {gbp(total - listBudget(list, weeklyBudget))} over its {gbp(listBudget(list, weeklyBudget))} budget
                </span>
              )} · made{' '}
              {new Date(list.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </div>
          </div>
        </div>
        <div className="meter">
          <div style={{ width: `${list.items.length ? (done / list.items.length) * 100 : 0}%` }} />
        </div>

        <div className="list-actions">
          {store?.online && store.search && pending.length > 0 && (
            <button className="btn btn-primary" onClick={() => setGuided(0)}>
              🛒 Shop online at {storeName}
            </button>
          )}
          <button className="btn btn-secondary" onClick={shareLink}>
            🔗 Send tickable link
          </button>
          <button className="btn btn-secondary" onClick={shareText}>
            💬 Send as text
          </button>
        </div>
        {copied && <div className="toast-inline">{copied}</div>}

        <ul className="shop-list">
          {list.items.map((i) => (
            <li key={i.key} className={i.done ? 'done' : ''}>
              <label>
                <input type="checkbox" checked={i.done} onChange={() => toggle(i.key)} />
                <span className="shop-name">
                  <strong>{i.name}</strong>
                  {i.detail && <span className="fine">{i.detail}</span>}
                </span>
              </label>
              <span className="list-item-side">
                {priceOf(i) !== undefined && <span className="price">{gbp(priceOf(i)!)}</span>}
                <span className="qty-mini">
                  <button
                    aria-label={(i.qty ?? 1) > 1 ? `Fewer ${i.name}` : `Remove ${i.name}`}
                    onClick={() => ((i.qty ?? 1) > 1 ? setQty(i, (i.qty ?? 1) - 1) : saveList({ ...list, items: list.items.filter((x) => x.key !== i.key) }))}
                  >
                    {(i.qty ?? 1) > 1 ? '−' : '✕'}
                  </button>
                  <span aria-label={`Quantity ${i.qty ?? 1}`}>{i.qty ?? 1}</span>
                  <button aria-label={`More ${i.name}`} onClick={() => setQty(i, (i.qty ?? 1) + 1)}>
                    +
                  </button>
                </span>
              </span>
            </li>
          ))}
        </ul>

        <ItemSearch
          placeholder={`Add to this list…`}
          onPick={(it) => {
            addUsual(list.store, { ...it, qty: 1 })
            const ing = it.ingredientId ? INGREDIENTS[it.ingredientId] : undefined
            saveList({
              ...list,
              items: [
                ...list.items,
                {
                  key: uid(),
                  name: it.name,
                  done: false,
                  detail: ing ? `1 × ${formatQty(ing.packSize, ing.unit).replace('×', '')}` : undefined,
                  price: ing ? Math.round(ing.packPrice * (store?.priceIndex ?? 1) * 100) / 100 : undefined,
                  add: ing ? { id: ing.id, qty: ing.packSize } : undefined,
                },
              ],
            })
          }}
        />
        <p className="fine">Items you add here also stay on your {storeName} shopping list for next time. Food you tick off goes into your pantry.</p>

        <div className="danger-zone">
          {confirmDelete ? (
            <div className="row-actions">
              <button
                className="btn btn-fav"
                onClick={() => {
                  deleteList(list.id)
                  onClose()
                }}
              >
                Yes, delete list
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
            </div>
          ) : (
            <button className="link danger" onClick={() => setConfirmDelete(true)}>
              Delete this list
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
