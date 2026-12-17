import { useMemo, useState } from 'react'
import { DishImage } from '../components/DishImage'
import { NewFoodForm } from '../components/NewFoodForm'
import { useCustom } from '../lib/custom'
import { INGREDIENT_LIST, INGREDIENTS } from '../data/ingredients'
import { RECIPES } from '../data/recipes'
import { Empty } from '../components/ui'
import { fitsPrefs, ingredientFitsDiet } from '../lib/diet'
import { pantryMatch } from '../lib/planner'
import { formatQty } from '../lib/shopping'
import type { Pantry, Preferences } from '../types'

const QUICK = ['onion', 'tomato', 'scotchbonnet', 'longrice', 'yam', 'plantain', 'fufuflour', 'bankumix', 'palmoil', 'groundnutpaste', 'eggs', 'choptom', 'potato', 'spaghetti', 'chickenlegs', 'goat', 'tilapia', 'tuna']

export function PantryView({
  pantry,
  setPantry,
  prefs,
  onOpen,
  onPlanAround,
}: {
  pantry: Pantry
  setPantry: (p: Pantry) => void
  prefs: Preferences
  onOpen: (recipeId: string) => void
  onPlanAround: () => void
}) {
  const [q, setQ] = useState('')
  const [newFood, setNewFood] = useState<string | null>(null)
  const custom = useCustom()
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s || !custom) return []
    return INGREDIENT_LIST.filter((i) => !i.staple && i.name.toLowerCase().includes(s)).slice(0, 8)
  }, [q, custom])

  const add = (id: string) => {
    const ing = INGREDIENTS[id]
    setPantry({ ...pantry, [id]: (pantry[id] ?? 0) + ing.packSize })
    setQ('')
  }
  const setQty = (id: string, qty: number) => {
    const next = { ...pantry }
    if (qty <= 0) delete next[id]
    else next[id] = qty
    setPantry(next)
  }

  const ids = Object.keys(pantry).filter((id) => INGREDIENTS[id])
  const isStaple = (id: string) => !!INGREDIENTS[id]?.staple
  const ideas = RECIPES.filter((r) => fitsPrefs(r, prefs))
    .map((r) => ({ r, m: pantryMatch(r, pantry, isStaple) }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m)
    .slice(0, 6)

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">{ids.length} items at home</div>
          <h1>Pantry</h1>
        </div>
      </header>
      <p className="lede-sm">Tell us what's already in your fridge and cupboards. Plans will use it up first, so you buy less and waste less.</p>

      {newFood !== null ? (
        <NewFoodForm
          initialName={newFood}
          onCancel={() => setNewFood(null)}
          onSaved={(ing) => {
            setNewFood(null)
            setPantry({ ...pantry, [ing.id]: ing.packSize })
            setQ('')
          }}
        />
      ) : (
        <div className="search-wrap">
          <input className="input" placeholder="Add an ingredient…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search ingredients" />
          {q.trim() && (
            <div className="suggest">
              {matches.map((i) => (
                <button key={i.id} type="button" onClick={() => add(i.id)}>
                  {i.name} <span className="fine">+{formatQty(i.packSize, i.unit).replace('×', '')}</span>
                </button>
              ))}
              <button type="button" className="suggest-new" onClick={() => setNewFood(q.trim())}>
                + Add “{q.trim()}” as a new food
              </button>
            </div>
          )}
        </div>
      )}

      <div className="chips quick">
        {QUICK.filter((id) => !pantry[id] && ingredientFitsDiet(id, prefs.diet, prefs.allergies)).map((id) => (
          <button key={id} className="chip" onClick={() => add(id)}>
            + {INGREDIENTS[id].name}
          </button>
        ))}
      </div>

      {ids.length === 0 ? (
        <Empty icon="🥫" title="Your pantry is empty">Add a few things you have and we'll build meals around them.</Empty>
      ) : (
        <ul className="pantry-list">
          {ids.map((id) => {
            const ing = INGREDIENTS[id]
            const step = ing.unit === 'g' || ing.unit === 'ml' ? Math.max(10, Math.round(ing.packSize / 4 / 10) * 10) : 1
            return (
              <li key={id}>
                <span>{ing.name}</span>
                <div className="stepper">
                  <button onClick={() => setQty(id, pantry[id] - step)} aria-label={`Less ${ing.name}`}>
                    −
                  </button>
                  <span>{formatQty(pantry[id], ing.unit)}</span>
                  <button onClick={() => setQty(id, pantry[id] + step)} aria-label={`More ${ing.name}`}>
                    +
                  </button>
                </div>
                <button className="icon-btn" onClick={() => setQty(id, 0)} aria-label={`Remove ${ing.name}`}>
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {ids.length > 0 && (
        <>
          <button className="btn btn-primary btn-block" onClick={onPlanAround}>
            Plan my week around these ✨
          </button>
          <h2 className="sub">Cook with what you have</h2>
          <div className="recipe-grid">
            {ideas.map(({ r, m }) => (
              <button key={r.id} className="recipe-card" onClick={() => onOpen(r.id)}>
                <DishImage recipe={r} className="rc-emoji" />
                <strong>{r.name}</strong>
                <span className="fine">{Math.round(m * 100)}% in your pantry</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
