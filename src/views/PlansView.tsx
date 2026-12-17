import { useState } from 'react'
import { DishImage } from '../components/DishImage'
import { RECIPE_BY_ID } from '../data/recipes'
import { MEAL_TYPES } from '../lib/planner'
import { lockCount, overlaps, planLabel, planStatus, type PlanStatus, type SavedPlan } from '../lib/savedPlans'

const STATUS: Record<PlanStatus, string> = { now: 'On now', upcoming: 'Upcoming', past: 'Finished' }

/** The Plan tab when no plan is open: every plan as a card, and a button to make another. */
export function PlansView({ plans, today, onOpen, onNew }: { plans: SavedPlan[]; today: string; onOpen: (id: string) => void; onNew: () => void }) {
  const [showPast, setShowPast] = useState(false)
  const byStart = [...plans].sort((a, b) => (a.plan.days[0]?.date ?? '').localeCompare(b.plan.days[0]?.date ?? ''))
  const live = byStart.filter((e) => planStatus(e.plan, today) !== 'past')
  const past = byStart.filter((e) => planStatus(e.plan, today) === 'past').reverse()

  if (!plans.length) {
    return (
      <div className="view">
        <header className="view-head">
          <div>
            <div className="eyebrow">Meal plans</div>
            <h1>Your plans</h1>
          </div>
        </header>
        <section className="card home-empty">
          <span className="home-empty-icon" aria-hidden>
            🗓️
          </span>
          <h2>No plans yet</h2>
          <p className="fine">Pick the days, who you're feeding and what you like to eat. We'll plan every meal around your budget and shop, with a shopping list to match.</p>
          <button className="btn btn-primary btn-lg" onClick={onNew}>
            Create new plan
          </button>
        </section>
      </div>
    )
  }

  const card = (e: SavedPlan) => {
    const status = planStatus(e.plan, today)
    const recipes = e.plan.days.flatMap((d) => MEAL_TYPES.map((m) => d.meals[m] && RECIPE_BY_ID[d.meals[m]!.recipeId]).filter((r) => !!r))
    const dinners = e.plan.days.map((d) => d.meals.dinner && RECIPE_BY_ID[d.meals.dinner.recipeId]).filter((r) => !!r)
    const { locked, total } = lockCount(e.plan)
    // Other plans covering some of the same days (only one of them can be used on Home).
    const clash = status === 'past' ? [] : overlaps(plans.filter((o) => o.id !== e.id), e.plan.days.map((d) => d.date).filter((d) => d >= today))
    return (
      <li key={e.id}>
        <button className={`plan-card card${status === 'now' ? ' now' : ''}`} onClick={() => onOpen(e.id)}>
          <span className="plan-card-top">
            <span className={`plan-status ${e.draft ? 'draft' : status}`}>{e.draft ? 'Not accepted yet' : STATUS[status]}</span>
            <span className="home-go" aria-hidden>
              ›
            </span>
          </span>
          <strong className="plan-card-title">{planLabel(e.plan)}</strong>
          <span className="fine">
            {e.plan.days.length} {e.plan.days.length === 1 ? 'day' : 'days'} · {recipes.length} meals
            {e.draft && ` · ${locked} of ${total} locked in`}
          </span>
          {clash.length > 0 && (
            <span className="plan-clash">
              ⚠ Shares {clash.reduce((n, c) => n + c.days.length, 0) === 1 ? 'a day' : 'days'} with {clash.map((c) => planLabel(c.entry.plan)).join(' and ')}. Open one to delete it, or
              make a new plan for those days to replace them.
            </span>
          )}
          <span className="saved-thumbs" aria-hidden>
            {(dinners.length ? dinners : recipes).slice(0, 5).map((r, i) => (
              <DishImage key={i} recipe={r!} className="saved-thumb" />
            ))}
          </span>
        </button>
      </li>
    )
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">Meal plans</div>
          <h1>Your plans</h1>
        </div>
        <button className="btn btn-primary" onClick={onNew}>
          + New plan
        </button>
      </header>
      {live.length ? (
        <ul className="plan-cards">{live.map(card)}</ul>
      ) : (
        <section className="card home-empty">
          <h2>Nothing planned from today</h2>
          <p className="fine">Your plans so far are finished. Make one for the days ahead.</p>
          <button className="btn btn-primary" onClick={onNew}>
            Create new plan
          </button>
        </section>
      )}
      {past.length > 0 && (
        <section className="past-plans">
          <button className="link" onClick={() => setShowPast(!showPast)} aria-expanded={showPast}>
            {showPast ? 'Hide' : 'Show'} past plans ({past.length})
          </button>
          {showPast && <ul className="plan-cards">{past.map(card)}</ul>}
        </section>
      )}
    </div>
  )
}
