import { useState } from 'react'
import { RECIPES } from '../data/recipes'
import { INGREDIENTS } from '../data/ingredients'
import { addCuisine, coverOf, cuisineById, cuisineOf, moveRecipe, recipesIn, removeCuisine, renameCuisine, useCuisines, type Cuisine } from '../lib/cuisine'
import { useCustom } from '../lib/custom'
import type { Preferences } from '../types'
import { DishImage } from './DishImage'
import { Sheet } from './ui'

const MEAL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' } as const

/** Settings card: every cuisine with its recipes; open one to add, move or remove recipes. */
export function CuisineManager({ prefs, set }: { prefs: Preferences; set: (patch: Partial<Preferences>) => void }) {
  const { list } = useCuisines()
  useCustom() // the family's own recipes count too
  const [open, setOpen] = useState<string | null>(null)
  const [name, setName] = useState('')

  const create = () => {
    const id = addCuisine(name)
    if (!id) return
    setName('')
    // Someone who picked particular cuisines expects a cuisine they just made to be on.
    if (prefs.cuisines?.length && !prefs.cuisines.includes(id)) set({ cuisines: [...prefs.cuisines, id] })
    setOpen(id)
  }

  const current = open ? cuisineById(open) : undefined
  return (
    <>
      <div className="field">
        <div className="field-label">Recipes in each cuisine</div>
        <div className="field-hint">Move a recipe to another cuisine, or make your own, e.g. Nigerian or Indian.</div>
      </div>
      <ul className="cuisine-rows">
        {list.map((c) => {
          const n = recipesIn(c.id).length
          const cover = coverOf(c)
          return (
            <li key={c.id}>
              <button className="cuisine-row" onClick={() => setOpen(c.id)}>
                {cover ? <DishImage recipe={cover} className="cuisine-thumb" /> : <span className="cuisine-thumb">🍽️</span>}
                <span className="cuisine-row-text">
                  <strong>{c.name}</strong>
                  <span className="fine">
                    {n} {n === 1 ? 'recipe' : 'recipes'}
                    {c.custom && ' · yours'}
                  </span>
                </span>
                <span className="cuisine-row-go" aria-hidden>
                  ›
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <form
        className="cuisine-new"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New cuisine, e.g. Nigerian" aria-label="New cuisine name" maxLength={30} />
        <button className="btn btn-secondary" type="submit" disabled={!name.trim()}>
          + Add
        </button>
      </form>
      {current && <CuisineSheet cuisine={current} onClose={() => setOpen(null)} />}
    </>
  )
}

function CuisineSheet({ cuisine, onClose }: { cuisine: Cuisine; onClose: () => void }) {
  const { list } = useCuisines()
  useCustom()
  const [q, setQ] = useState('')
  const [rename, setRename] = useState(cuisine.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const inside = recipesIn(cuisine.id)

  const s = q.trim().toLowerCase()
  const results = !s
    ? []
    : RECIPES.filter(
      (r) =>
        cuisineOf(r) !== cuisine.id &&
        (r.name.toLowerCase().includes(s) ||
          r.cuisine.toLowerCase().includes(s) ||
          (cuisineById(cuisineOf(r))?.name.toLowerCase().includes(s) ?? false) ||
          r.ingredients.some((ri) => INGREDIENTS[ri.id]?.name.toLowerCase().includes(s))),
      ).slice(0, 30)

  return (
    <Sheet open onClose={onClose} title={cuisine.name}>
      <div className="sheet-body cuisine-sheet">
        <div className="eyebrow">Cuisine</div>
        {cuisine.custom ? (
          <input
            className="input cuisine-rename"
            value={rename}
            onChange={(e) => setRename(e.target.value)}
            onBlur={() => (rename.trim() ? renameCuisine(cuisine.id, rename) : setRename(cuisine.name))}
            aria-label="Cuisine name"
            maxLength={30}
          />
        ) : (
          <h2 className="cuisine-sheet-title">{cuisine.name}</h2>
        )}

        <h3 className="cuisine-sub">Add recipes</h3>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any recipe, cuisine or ingredient" aria-label="Search recipes to add" />
        {q.trim() && results.length === 0 && <p className="fine">No other recipes match.</p>}
        {results.length > 0 && (
          <ul className="cuisine-recipes">
            {results.map((r) => (
              <li key={r.id}>
                <DishImage recipe={r} className="cuisine-thumb small" />
                <span className="cuisine-row-text">
                  <strong>{r.name}</strong>
                  <span className="fine">
                    {MEAL[r.meal]} · now in {cuisineById(cuisineOf(r))?.name}
                  </span>
                </span>
                <button className="btn btn-secondary btn-small" onClick={() => moveRecipe(r.id, cuisine.id)} aria-label={`Add ${r.name} to ${cuisine.name}`}>
                  + Add
                </button>
              </li>
            ))}
          </ul>
        )}

        <h3 className="cuisine-sub">
          In {cuisine.name} · {inside.length}
        </h3>
        {inside.length === 0 ? (
          <p className="fine">No recipes yet. Search above to add some.</p>
        ) : (
          (['breakfast', 'lunch', 'dinner'] as const).map((m) => {
            const inMeal = inside.filter((r) => r.meal === m)
            if (!inMeal.length) return null
            return (
              <div key={m} className="meal-group">
                <h4 className="meal-group-title">
                  {MEAL[m]} <span>{inMeal.length}</span>
                </h4>
                <ul className="cuisine-recipes">
                  {inMeal.map((r) => (
              <li key={r.id}>
                <DishImage recipe={r} className="cuisine-thumb small" />
                <span className="cuisine-row-text">
                  <strong>{r.name}</strong>
                </span>
                <select className="cuisine-move" value={cuisine.id} onChange={(e) => moveRecipe(r.id, e.target.value)} aria-label={`Move ${r.name} to another cuisine`}>
                  <option value={cuisine.id}>Move to…</option>
                  {list
                    .filter((c) => c.id !== cuisine.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </li>
                  ))}
                </ul>
              </div>
            )
          })
        )}

        {cuisine.custom &&
          (confirmDelete ? (
            <div className="confirm-row">
              <span className="fine">Delete {cuisine.name}? Its recipes go back to their usual cuisines.</span>
              <button
                className="btn btn-ghost danger"
                onClick={() => {
                  removeCuisine(cuisine.id)
                  onClose()
                }}
              >
                Delete
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </div>
          ) : (
            <button className="link danger" onClick={() => setConfirmDelete(true)}>
              Delete this cuisine
            </button>
          ))}
      </div>
    </Sheet>
  )
}
