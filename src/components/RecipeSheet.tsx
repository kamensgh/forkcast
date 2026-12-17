import { useState } from 'react'
import { CookingMode } from './CookingMode'
import { RecipePhoto } from './RecipePhoto'
import { INGREDIENTS } from '../data/ingredients'
import { dietLabels } from '../lib/diet'
import { dayLabel } from '../lib/format'
import { portionFor } from '../lib/portion'
import { formatQty } from '../lib/shopping'
import type { Pantry, Plan, PlannedMeal, Recipe } from '../types'
import { Sheet, Stepper } from './ui'

export function RecipeSheet({
  recipe,
  onClose,
  household,
  calories,
  pantry,
  favourite,
  onToggleFavourite,
  plan,
  onAddToPlan,
  onEdit,
  planned,
  onBigPot,
  onCooked,
}: {
  recipe: Recipe | null
  onClose: () => void
  household: number
  calories: number
  pantry: Pantry
  favourite: boolean
  onToggleFavourite: () => void
  plan?: Plan | null
  onAddToPlan?: (dayIndex: number) => void
  /** Only for the family's own recipes. */
  onEdit?: () => void
  /** Set when opened from a meal in the plan. */
  planned?: PlannedMeal & { pot: number; room: number; potDay?: string }
  onBigPot?: (extraDays: number) => void
  onCooked?: (scale: number) => void
}) {
  const pot = planned?.leftoverOf === undefined ? (planned?.pot ?? 1) : 1
  const [servings, setServings] = useState(household * pot)
  const [cooking, setCooking] = useState(false)
  const [picking, setPicking] = useState(false)
  const [added, setAdded] = useState<string | null>(null)

  if (!recipe) return null
  const portion = portionFor(recipe, calories)
  const k = (servings / recipe.servings) * portion
  const main = recipe.ingredients.filter((ri) => !INGREDIENTS[ri.id]?.staple)
  const staples = recipe.ingredients.filter((ri) => INGREDIENTS[ri.id]?.staple)

  return (
    <Sheet open onClose={onClose} title={recipe.name}>
      <RecipePhoto recipe={recipe} />
      <div className="recipe-head">
        <div className="eyebrow">
          {recipe.meal} · {recipe.cuisine}
        </div>
        <h2>{recipe.name}</h2>
        {recipe.source && (
          <a className="source-link" href={recipe.source.url} target="_blank" rel="noopener noreferrer">
            From {recipe.source.platform}
            {recipe.source.author ? ` · ${recipe.source.author}` : ''} ↗
          </a>
        )}
        <div className="tags">
          {dietLabels(recipe).map((l) => (
            <span key={l} className="tag">
              {l}
            </span>
          ))}
        </div>
        <div className="stats">
          <div>
            <strong>{Math.round(recipe.kcal * portion)}</strong>
            <span>kcal</span>
          </div>
          <div>
            <strong>{Math.round(recipe.protein * portion)}g</strong>
            <span>protein</span>
          </div>
          <div>
            <strong>{recipe.minutes}</strong>
            <span>minutes</span>
          </div>
        </div>
        {planned?.potDay && <div className="pot-note">🥡 Leftovers from the big pot cooked {planned.potDay}. Just reheat.</div>}
        {planned?.cooked && <div className="toast-inline">✓ Cooked</div>}
        <button className="btn btn-primary btn-lg btn-block" onClick={() => setCooking(true)}>
          👩🏾‍🍳 Cook this {pot > 1 ? `(big pot for ${pot} days)` : 'now'}
        </button>
        <div className="row-actions">
          <button className={`btn ${favourite ? 'btn-fav' : 'btn-secondary'}`} onClick={onToggleFavourite}>
            {favourite ? '♥ Saved' : '♡ Save'}
          </button>
          {plan && onAddToPlan && (
            <button className="btn btn-secondary" onClick={() => setPicking(!picking)}>
              + Add to plan
            </button>
          )}
          {onEdit && (
            <button className="btn btn-secondary" onClick={onEdit}>
              ✏️ Edit
            </button>
          )}
        </div>
        {added && <div className="toast-inline">Added to {added} ✓</div>}
        {picking && plan && onAddToPlan && (
          <div className="day-picker">
            <div className="field-hint">Replace {recipe.meal} on…</div>
            <div className="chips">
              {plan.days.map((d, i) => (
                <button
                  key={d.date}
                  className="chip"
                  onClick={() => {
                    onAddToPlan(i)
                    setPicking(false)
                    setAdded(dayLabel(d.date, 'long'))
                  }}
                >
                  {dayLabel(d.date)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {planned && planned.leftoverOf === undefined && onBigPot && (planned.room > 0 || pot > 1) && (
        <section className="recipe-section pot-box">
          <h3>🍲 Cook a big pot?</h3>
          <p className="fine">Cook once and eat it again on the following days. The shopping list buys enough for the whole pot.</p>
          <div className="chips">
            {[1, 2, 3].filter((n) => n - 1 <= planned.room).map((n) => (
              <button
                key={n}
                type="button"
                className={`chip${pot === n ? ' chip-on' : ''}`}
                aria-pressed={pot === n}
                onClick={() => {
                  onBigPot(n - 1)
                  setServings(household * n)
                }}
              >
                {n === 1 ? 'Just this day' : `For ${n} days`}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="recipe-section">
        <div className="section-row">
          <h3>Ingredients</h3>
          <Stepper value={servings} onChange={setServings} min={1} max={12} format={(v) => `${v} serving${v === 1 ? '' : 's'}`} />
        </div>
        <ul className="ing-list">
          {main.map((ri) => {
            const ing = INGREDIENTS[ri.id]
            const have = (pantry[ri.id] ?? 0) > 0
            return (
              <li key={ri.id} className={have ? 'have' : ''}>
                <span>{ing.name}</span>
                <span className="qty">
                  {have && <em>in pantry</em>}
                  {formatQty(ri.qty * k, ing.unit)}
                </span>
              </li>
            )
          })}
        </ul>
        {portion !== 1 && <p className="fine">Portions are sized at {portion}× to fit your {calories.toLocaleString()} kcal daily goal.</p>}
        {staples.length > 0 && <p className="fine">Plus from the cupboard: {staples.map((s) => INGREDIENTS[s.id].name.toLowerCase()).join(', ')}.</p>}
      </section>

      <section className="recipe-section">
        <h3>Method</h3>
        <ol className="steps">
          {recipe.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>

      {cooking && (
        <CookingMode
          recipe={recipe}
          scale={k}
          people={`${servings} serving${servings === 1 ? '' : 's'}${pot > 1 ? ` · ${pot}-day pot` : ''}`}
          onClose={() => setCooking(false)}
          onCooked={onCooked ? () => onCooked(k) : undefined}
        />
      )}
    </Sheet>
  )
}
