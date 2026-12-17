import { useState } from 'react'
import { RECIPE_BY_ID } from '../data/recipes'
import { DishImage } from '../components/DishImage'
import { SUPERMARKET_BY_ID } from '../data/supermarkets'
import { dayLabel } from '../lib/format'
import { Meter } from '../components/ui'
import { potDays } from '../lib/batch'
import { lockCount, planLabel } from '../lib/savedPlans'
import { dayTarget, MEAL_TYPES, planBudget } from '../lib/planner'
import { portionKcal } from '../lib/portion'
import { gbp, type CostSummary } from '../lib/shopping'
import type { MealType, Plan, Preferences } from '../types'
import { StoreLogo } from '../components/StoreLogo'

const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }

export function PlanView({
  plan,
  prefs,
  summary,
  onOpen,
  onSwap,
  onToggleLock,
  onRemoveMeal,
  onAddMeal,
  onRegenerate,
  generating,
  shopTotals,
  onStore,
  onAccept,
  onLockAll,
  onBack,
  onDelete,
  draft,
}: {
  plan: Plan
  prefs: Preferences
  summary: CostSummary
  onOpen: (recipeId: string, dayIndex: number, meal: MealType) => void
  onSwap: (dayIndex: number, meal: MealType) => void
  onToggleLock: (dayIndex: number, meal: MealType) => void
  /** Takes a meal out of the plan. */
  onRemoveMeal: (dayIndex: number, meal: MealType) => void
  /** Puts a meal back into an empty slot (the best fit for the rest of the plan). */
  onAddMeal: (dayIndex: number, meal: MealType) => void
  onRegenerate: () => void
  generating: boolean
  /** This week's estimate at each of the family's shops. */
  shopTotals?: Record<string, number> | null
  onStore?: (id: string) => void
  /** Accepts the plan (every meal locked in) and goes back to the list. */
  onAccept: () => void
  onLockAll: () => void
  /** Back to the list of plans. */
  onBack: () => void
  onDelete: () => void
  /** Not accepted yet. */
  draft: boolean
}) {
  const locks = lockCount(plan)
  // Meal slots this plan uses (or the family plans by default): an emptied one can be added back.
  const slotsInPlan = MEAL_TYPES.filter((m) => prefs.meals[m] || plan.days.some((d) => d.meals[m]))
  const allLocked = locks.total > 0 && locks.locked === locks.total
  const [confirmDelete, setConfirmDelete] = useState(false)
  // The budget is weekly; this plan gets its share for its number of days.
  const budget = planBudget(prefs, plan.days.length)
  const [comparing, setComparing] = useState(false)
  // Budget bar and note, folded away by default.
  const [budgetOpen, setBudgetOpen] = useState(false)
  const target = dayTarget(prefs)
  const over = summary.total - budget
  const shop = SUPERMARKET_BY_ID[prefs.supermarket]?.name ?? 'your shop'
  const compared = Object.entries(shopTotals ?? {}).sort((a, b) => a[1] - b[1])
  const canCompare = compared.length > 1 && !!onStore
  const maxTotal = Math.max(1, ...compared.map(([, t]) => t))
  const avgKcal = Math.round(
    plan.days.reduce((s, d) => s + Object.values(d.meals).reduce((x, m) => x + (m && RECIPE_BY_ID[m.recipeId] ? portionKcal(RECIPE_BY_ID[m.recipeId], prefs) : 0), 0), 0) / plan.days.length,
  )

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <button className="link back-link" onClick={onBack}>
            ← All plans
          </button>
          <h1 className="plan-title">{planLabel(plan)}</h1>
          <div className="fine">
            {planLabel(plan).includes('days ·') ? '' : `${plan.days.length} ${plan.days.length === 1 ? 'day' : 'days'} · `}
            {draft ? 'Not accepted yet' : 'Accepted ✓'}
          </div>
        </div>
        <button className="btn btn-secondary" onClick={onRegenerate} disabled={generating} title="Swap every meal you haven't locked for a different one">
          {generating ? 'Shuffling…' : '↻ Shuffle meals'}
        </button>
      </header>

      {!allLocked && (
        <div className="plan-tools">
          <button className="link" onClick={onLockAll}>
            🔒 Lock all meals
          </button>
        </div>
      )}

      <div className="card summary">
        <div className="summary-row">
          <div>
            <div className="big">{gbp(summary.total)}</div>
            <div className="fine">
              est. at{' '}
              {canCompare ? (
                <button className="shop-compare-toggle" onClick={() => setComparing(!comparing)} aria-expanded={comparing} aria-controls="shop-compare">
                  {shop}
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden className={comparing ? 'up' : ''}>
                    <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ) : (
                shop
              )}
            </div>
          </div>
          <div className="right">
            <div className="big">{avgKcal.toLocaleString()}</div>
            <div className="fine">kcal/day avg · goal {Math.round(target).toLocaleString()}</div>
          </div>
        </div>
        {canCompare && comparing && (
          <div id="shop-compare" className="shop-compare">
            <div className="shop-compare-head">This week at your shops</div>
            {compared.map(([id, total], i) => {
              const s = SUPERMARKET_BY_ID[id]
              const on = id === prefs.supermarket
              return (
                <button key={id} className={`shop-compare-row${on ? ' on' : ''}`} onClick={() => {
                    onStore?.(id)
                    setComparing(false)
                  }}
                  aria-pressed={on}
                >
                  <StoreLogo store={s} size={20} />
                  <span className="shop-compare-name">
                    {s?.name ?? id}
                    {i === 0 && <em>cheapest</em>}
                  </span>
                  <span className="shop-compare-bar" aria-hidden>
                    <i style={{ width: `${(total / maxTotal) * 100}%` }} />
                  </span>
                  <span className="shop-compare-total">
                    {gbp(total)}
                    {i > 0 && <small>+{gbp(total - compared[0][1])}</small>}
                  </span>
                </button>
              )
            })}
            <p className="fine">Tap a shop to price your plan and shopping list there. Prices are rough estimates for each shop.</p>
          </div>
        )}
        <button className="budget-toggle" onClick={() => setBudgetOpen(!budgetOpen)} aria-expanded={budgetOpen} aria-controls="budget-detail">
          <span className={over > 0 ? 'warn' : ''}>
            Budget · {over > 0 ? `${gbp(over)} over` : `${gbp(-over)} under`}
          </span>
          <svg className="chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden>
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {budgetOpen && (
          <div id="budget-detail" className="budget-detail">
            <Meter value={summary.total} max={budget} label="Budget used" />
            <div className="fine">
              {over > 0 ? (
                <span className="warn">
                  {gbp(over)} over your {gbp(budget)} budget{plan.days.length !== 7 ? ` for ${plan.days.length} days` : ''}. Try a cheaper shop, the "Save money" goal or fewer meals.
                </span>
              ) : (
                <span>
                  {gbp(-over)} under your {gbp(budget)} budget{plan.days.length !== 7 ? ` for ${plan.days.length} days` : ''}
                  {summary.pantrySaving > 0.5 && <> · {gbp(summary.pantrySaving)} saved using your pantry</>}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {plan.days.map((day, di) => {
        return (
          <section key={day.date} className="day">
            <div className="day-head">
              <h2>{dayLabel(day.date, 'long')}</h2>
            </div>
            {MEAL_TYPES.filter((m) => day.meals[m] || slotsInPlan.includes(m)).map((meal) => {
              const pm = day.meals[meal]
              if (!pm)
                return (
                  <button key={meal} className="meal meal-empty" onClick={() => onAddMeal(di, meal)}>
                    + Add {MEAL_LABEL[meal].toLowerCase()}
                  </button>
                )
              const recipe = RECIPE_BY_ID[pm.recipeId]
              if (!recipe) return null
              return (
                <div key={meal} className={`meal${pm.cooked ? ' meal-cooked' : ''}`}>
                  <button className="meal-main" onClick={() => onOpen(recipe.id, di, meal)}>
                    <DishImage recipe={recipe} className="meal-emoji" />
                    <span className="meal-text">
                      <span className="meal-type">
                        {MEAL_LABEL[meal]}
                        {pm.cooked && <span className="meal-badge done">✓ cooked</span>}
                        {pm.leftoverOf !== undefined && <span className="meal-badge">🥡 leftovers from {dayLabel(plan.days[pm.leftoverOf].date)}</span>}
                        {pm.leftoverOf === undefined && potDays(plan, di, meal) > 1 && <span className="meal-badge">🍲 big pot · {potDays(plan, di, meal)} days</span>}
                      </span>
                      <strong>{recipe.name}</strong>
                    </span>
                  </button>
                  <div className="meal-actions">
                    <button
                      className={`icon-btn${pm.locked ? ' on' : ''}`}
                      onClick={() => onToggleLock(di, meal)}
                      aria-label={pm.locked ? `Unlock ${recipe.name}` : `Lock in ${recipe.name}`}
                      title={pm.locked ? 'Locked in: kept when you make a new plan' : 'Lock in this meal'}
                    >
                      {pm.locked ? '🔒' : '🔓'}
                    </button>
                    <button className="icon-btn" onClick={() => onSwap(di, meal)} aria-label="Swap meal" title="Swap">
                      ⇄
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => onRemoveMeal(di, meal)}
                      aria-label={`Remove ${MEAL_LABEL[meal].toLowerCase()} on ${dayLabel(day.date, 'long')}`}
                      title="Remove this meal"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )
            })}
          </section>
        )
      })}

      <div className="accept-bar">
        {draft ? (
          <>
            <button className="btn btn-primary btn-block" onClick={onAccept} disabled={!allLocked}>
              Accept and save plan
            </button>
            {!allLocked && (
              <p className="accept-hint">
                🔒 Lock every meal you're happy with to accept · {locks.locked} of {locks.total} locked
              </p>
            )}
          </>
        ) : (
          <>
            <button className="btn btn-primary btn-block is-saved" onClick={onBack}>
              ✓ Saved · Back to all plans
            </button>
            <p className="accept-hint">Changes to an accepted plan save as you go.</p>
          </>
        )}
        {confirmDelete ? (
          <div className="confirm-row">
            <span className="fine">Delete the plan for {planLabel(plan)}? This can't be undone.</span>
            <button className="btn btn-ghost danger" onClick={onDelete}>
              Delete
            </button>
            <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
              Keep
            </button>
          </div>
        ) : (
          <button className="link danger delete-plan" onClick={() => setConfirmDelete(true)}>
            Delete this plan
          </button>
        )}
      </div>
    </div>
  )
}
