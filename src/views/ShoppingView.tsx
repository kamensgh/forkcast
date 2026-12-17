import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from '../components/ExternalLink'
import { ItemSearch } from '../components/ItemSearch'
import { ShoppingListSheet } from '../components/ShoppingListSheet'
import { Meter, Sheet, Stepper } from '../components/ui'
import { planBudget } from '../lib/planner'
import { INGREDIENTS } from '../data/ingredients'
import { SUPERMARKETS, SUPERMARKET_BY_ID } from '../data/supermarkets'
import { addUsual, createList, itemPrice, listBudget, removeUsual, useLists, type ListItem } from '../lib/lists'
import { formatQty, gbp, type CostSummary, type ShoppingItem } from '../lib/shopping'
import type { Aisle, Preferences } from '../types'
import { StoreLogo } from '../components/StoreLogo'

function packLabel(item: ShoppingItem) {
  const { ingredient: ing, packs } = item
  const size = formatQty(ing.packSize, ing.unit).replace('×', '')
  if (ing.packSize === 1 && (ing.unit === 'pc' || ing.unit === 'clove')) return `×${packs}`
  return `${packs} × ${size}${ing.unit === 'pc' ? ' pack' : ''}`
}

/**
 * The Shop tab: the week's items plus each shop's usual items. Tick the ones you want,
 * then "Create shopping list" turns them into a list for the chosen shop.
 */
export function ShoppingView({
  summary,
  prefs,
  checked: selected,
  setChecked: setSelected,
  onStore,
  shopTotals,
  planDays,
  onBudget,
  allShopTotals,
  onChangeShop,
}: {
  summary: CostSummary | null
  prefs: Preferences
  /** Items ticked for the next list: ingredient ids, and "u:<id>" for usual items. */
  checked: Record<string, boolean>
  setChecked: (c: Record<string, boolean>) => void
  onStore: (id: string) => void
  shopTotals: Record<string, number>
  /** Days in the plan being shopped for (the weekly budget is shared out over them). */
  planDays: number
  onBudget: (weekly: number) => void
  /** This plan's food at every shop we know. */
  allShopTotals: Record<string, number>
  /** Shop somewhere else (added to the family's shops if it isn't one yet). */
  onChangeShop: (id: string) => void
}) {
  const [changing, setChanging] = useState(false)
  const { usual: usualByStore, lists } = useLists()
  const [openList, setOpenList] = useState<string | null>(null)
  const storeId = prefs.supermarket
  const store = SUPERMARKET_BY_ID[storeId]
  const shopRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Keep the selected shop visible in the sideways-scrolling row.
    shopRow.current?.querySelector('.store-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [storeId])
  const budget = planBudget(prefs, planDays)
  const myShops = SUPERMARKETS.filter((s) => prefs.supermarkets.includes(s.id))
  const cheapest = myShops.reduce<string | null>((best, s) => (best === null || (shopTotals[s.id] ?? Infinity) < (shopTotals[best] ?? Infinity) ? s.id : best), null)

  const toBuy = summary?.items.filter((i) => i.packs > 0) ?? []
  const fromPantry = summary?.items.filter((i) => i.packs === 0) ?? []
  const usual = usualByStore[storeId] ?? []
  const usualPrice = (u: (typeof usual)[number]) => {
    const ing = u.ingredientId ? INGREDIENTS[u.ingredientId] : undefined
    return ing ? ing.packPrice * (store?.priceIndex ?? 1) * u.qty : undefined
  }

  const selPlan = toBuy.filter((i) => selected[i.ingredient.id])
  const selUsual = usual.filter((u) => selected[`u:${u.id}`])
  const count = selPlan.length + selUsual.length
  const selTotal = selPlan.reduce((s, i) => s + i.cost, 0) + selUsual.reduce((s, u) => s + (usualPrice(u) ?? 0), 0)
  const allKeys = [...toBuy.map((i) => i.ingredient.id), ...usual.map((u) => `u:${u.id}`)]
  const toggle = (key: string) => setSelected({ ...selected, [key]: !selected[key] })

  // One list by aisle: the plan's food, plus the things the family added themselves (kept for next time).
  const groups = new Map<Aisle | 'Other', { plan: ShoppingItem[]; usual: typeof usual }>()
  const group = (a: Aisle | 'Other') => groups.get(a) ?? groups.set(a, { plan: [], usual: [] }).get(a)!
  for (const i of toBuy) group(i.ingredient.aisle).plan.push(i)
  for (const u of usual) group((u.ingredientId && INGREDIENTS[u.ingredientId]?.aisle) || 'Other').usual.push(u)
  const other = groups.get('Other')
  if (other) {
    groups.delete('Other')
    groups.set('Other', other)
  }

  const create = () => {
    const items: Omit<ListItem, 'done'>[] = [
      ...selPlan.map((i) => ({ key: i.ingredient.id, name: i.ingredient.name, detail: packLabel(i), price: Math.round(i.cost * 100) / 100, add: { id: i.ingredient.id, qty: i.packs * i.ingredient.packSize } })),
      ...selUsual.map((u) => {
        const p = usualPrice(u)
        const ing = u.ingredientId ? INGREDIENTS[u.ingredientId] : undefined
        return {
          key: `u:${u.id}`,
          name: u.name,
          detail: u.qty > 1 ? `×${u.qty}` : undefined,
          price: p === undefined ? undefined : Math.round(p * 100) / 100,
          add: ing ? { id: ing.id, qty: ing.packSize * u.qty } : undefined,
        }
      }),
    ]
    // The same food from the plan and from "added by you" becomes one line.
    const merged: typeof items = []
    for (const it of items) {
      const same = it.add && merged.find((m) => m.add?.id === it.add!.id)
      if (!same) merged.push(it)
      else {
        same.detail = [same.detail, it.detail ?? '×1'].filter(Boolean).join(' + ')
        if (it.price !== undefined) same.price = Math.round(((same.price ?? 0) + it.price) * 100) / 100
        same.add = { id: same.add!.id, qty: same.add!.qty + it.add!.qty }
      }
    }
    const list = createList(storeId, merged, budget)
    setSelected({})
    setOpenList(list.id)
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">{count ? `${count} selected` : 'Tick what you need'}</div>
          <h1>Shopping</h1>
        </div>
      </header>

      <div ref={shopRow} className="store-scroll" role="radiogroup" aria-label="Shop for this list">
        {myShops.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={storeId === s.id}
            className={`store store-sm${storeId === s.id ? ' store-on' : ''}`}
            style={{ ['--store' as string]: s.color }}
            onClick={() => onStore(s.id)}
          >
            <StoreLogo store={s} size={20} />
            {s.name}
            {shopTotals[s.id] !== undefined && <span className="store-total">{gbp(shopTotals[s.id])}</span>}
            {myShops.length > 1 && s.id === cheapest && <span className="store-best">cheapest</span>}
          </button>
        ))}
        <button className="store store-sm store-change" onClick={() => setChanging(true)}>
          ⇄ Change shop
        </button>
      </div>

      {changing && (
        <Sheet open onClose={() => setChanging(false)} title="Change shop">
          <div className="sheet-body">
            <h2 className="sheet-title">Where are you shopping?</h2>
            <p className="fine">Rough estimates for this plan's food at each shop.</p>
            <ul className="shop-list change-shop">
              {[...SUPERMARKETS]
                .sort((a, b) => (allShopTotals[a.id] ?? Infinity) - (allShopTotals[b.id] ?? Infinity))
                .map((s, i) => {
                  const on = s.id === storeId
                  const notes = [i === 0 && 'Cheapest', prefs.supermarkets.includes(s.id) && 'One of your shops', s.online && 'Delivers'].filter(Boolean).join(' · ')
                  return (
                    <li key={s.id}>
                      <button
                        className={`change-shop-row${on ? ' on' : ''}`}
                        aria-pressed={on}
                        onClick={() => {
                          onChangeShop(s.id)
                          setChanging(false)
                        }}
                      >
                        <StoreLogo store={s} size={28} />
                        <span className="shop-name">
                          <strong>{s.name}</strong>
                          {notes && <span className="fine">{notes}</span>}
                        </span>
                        {allShopTotals[s.id] !== undefined && <span className="list-price">{gbp(allShopTotals[s.id])}</span>}
                        <span className="change-shop-tick" aria-hidden>
                          {on ? '✓' : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
            </ul>
          </div>
        </Sheet>
      )}

      {lists.length > 0 && (
        <section className="aisle">
          <h2>Your lists</h2>
          <ul className="shop-list saved-lists">
            {lists.slice(0, 6).map((l) => {
              const s = SUPERMARKET_BY_ID[l.store]
              const got = l.items.filter((i) => i.done).length
              const allGot = l.items.length > 0 && got === l.items.length
              const total = l.items.reduce((n, i) => n + (itemPrice(i, l.store) ?? 0), 0)
              return (
                <li key={l.id}>
                  <button className={`saved-list${allGot ? ' all-got' : ''}`} style={{ ['--store' as string]: s?.color ?? 'var(--green)' }} onClick={() => setOpenList(l.id)}>
                    <span className="list-badge" aria-hidden>
                      {allGot ? '✓' : <StoreLogo store={s} size={28} />}
                    </span>
                    <span className="shop-name">
                      <strong>{s?.name ?? 'Shop'} list</strong>
                      <span className="fine">
                        {allGot ? 'All got ✓' : `${got} of ${l.items.length} got`} · {l.items.length} {l.items.length === 1 ? 'item' : 'items'} ·{' '}
                        {new Date(l.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </span>
                      <span className="list-progress" aria-hidden>
                        <i style={{ width: `${l.items.length ? (got / l.items.length) * 100 : 0}%` }} />
                      </span>
                    </span>
                    {total > 0 && (
                      <span className={`list-price${total > listBudget(l, prefs.budget) ? ' over' : ''}`}>
                        {gbp(total)}
                        {total > listBudget(l, prefs.budget) && <small>over budget</small>}
                      </span>
                    )}
                    <span className="home-go" aria-hidden>
                      ›
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {summary && toBuy.length > 0 && (
        <div className="card summary">
          <div className="summary-row">
            <div>
              <div className="big">{gbp(summary.total)}</div>
              <div className="fine">this week's food at {store?.name}</div>
            </div>
            <div className="right">
              <div className="big">{gbp(summary.wasteValue)}</div>
              <div className="fine">fresh food left over</div>
            </div>
          </div>
          <Meter value={summary.total} max={budget} label="Budget" />
          <div className={`fine${summary.total > budget ? ' warn' : ''}`}>
            {summary.total > budget ? `${gbp(summary.total - budget)} over` : `${gbp(budget - summary.total)} under`} your {gbp(budget)} budget
            {planDays !== 7 && ` for ${planDays} days`}
          </div>
          <div className="budget-edit">
            <span>Weekly budget</span>
            <Stepper value={prefs.budget} onChange={onBudget} min={15} max={300} step={5} format={(v) => `£${v}`} />
          </div>
        </div>
      )}

      <ItemSearch
        placeholder={`Add something else from ${store?.name ?? 'the shop'}…`}
        onPick={(it) => {
          const added = addUsual(storeId, { ...it, qty: 1 })
          setSelected({ ...selected, [`u:${added.id}`]: true })
        }}
      />
      {groups.size === 0 && <p className="fine">Add the things you always buy here, like rice, milk, Milo or toilet roll. They stay on your list for next time.</p>}

      {[...groups].map(([aisle, { plan: items, usual: extras }], gi) => (
        <section key={aisle} className="aisle">
          {gi === 0 ? (
            <div className="aisle-head">
              <h2>{aisle}</h2>
              <button className="btn btn-secondary btn-small" onClick={() => setSelected(count === allKeys.length ? {} : Object.fromEntries(allKeys.map((k) => [k, true])))}>
                {count === allKeys.length ? 'Clear' : 'Select all'}
              </button>
            </div>
          ) : (
            <h2>{aisle}</h2>
          )}
          <ul className="shop-list">
            {items.map((i) => {
              const on = !!selected[i.ingredient.id]
              return (
                <li key={i.ingredient.id} className={on ? 'picked' : ''}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => toggle(i.ingredient.id)} />
                    <span className="shop-name">
                      <strong>{i.ingredient.name}</strong>
                      <span className="fine">
                        {packLabel(i)}
                        {i.have > 0 && ` · ${formatQty(i.have, i.ingredient.unit)} from pantry`}
                        {i.leftover > 0 && i.ingredient.aisle !== 'Cupboard' && i.ingredient.aisle !== 'Frozen' && ` · ${formatQty(i.leftover, i.ingredient.unit)} spare`}
                      </span>
                    </span>
                  </label>
                  <span className="price">{gbp(i.cost)}</span>
                  {store?.search && (
                    <ExternalLink className="icon-btn" href={store.search(i.ingredient.name)} aria-label={`Find ${i.ingredient.name} at ${store.name}`} title={`Find at ${store.name}`}>
                      ↗
                    </ExternalLink>
                  )}
                </li>
              )
            })}
            {extras.map((u) => {
              const key = `u:${u.id}`
              const p = usualPrice(u)
              return (
                <li key={u.id} className={selected[key] ? 'picked' : ''}>
                  <label>
                    <input type="checkbox" checked={!!selected[key]} onChange={() => toggle(key)} />
                    <span className="shop-name">
                      <strong>{u.name}</strong>
                      <span className="fine">
                        Added by you{u.qty > 1 ? ` · ×${u.qty}` : ''} ·{' '}
                        <button
                          className="link remove-added"
                          onClick={(e) => {
                            e.preventDefault() // inside the row's label: don't tick it too
                            removeUsual(storeId, u.id)
                          }}
                          aria-label={`Remove ${u.name} from your list`}
                        >
                          Remove
                        </button>
                      </span>
                    </span>
                  </label>
                  {p !== undefined && <span className="price">{gbp(p)}</span>}
                  {store?.search && (
                    <ExternalLink className="icon-btn" href={store.search(u.name)} aria-label={`Find ${u.name} at ${store.name}`} title={`Find at ${store.name}`}>
                      ↗
                    </ExternalLink>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {fromPantry.length > 0 && (
        <section className="aisle">
          <h2>Already in your pantry</h2>
          <p className="fine">{fromPantry.map((i) => i.ingredient.name).join(', ')}</p>
        </section>
      )}
      {summary && summary.staples.length > 0 && (
        <section className="aisle">
          <h2>Check the cupboard</h2>
          <p className="fine">You'll also need: {summary.staples.map((s) => s.name.toLowerCase()).join(', ')}.</p>
        </section>
      )}
      <p className="fine center">Prices are estimates based on typical pack sizes and price levels, so they will vary in store.</p>

      {count > 0 && (
        <div className="sticky-apply">
          {selTotal > budget && (
            <p className="over-note" role="status">
              ⚠ {gbp(selTotal - budget)} over your {gbp(budget)} budget{planDays !== 7 ? ` for ${planDays} days` : ''}
            </p>
          )}
          <button className="btn btn-primary btn-lg btn-block" onClick={create}>
            Create {store?.name} list · {count} item{count === 1 ? '' : 's'}
            {selTotal > 0 && ` · ${gbp(selTotal)}`}
          </button>
        </div>
      )}

      {openList && <ShoppingListSheet listId={openList} onClose={() => setOpenList(null)} weeklyBudget={prefs.budget} />}
    </div>
  )
}
