import { useState } from 'react'
import { DishImage } from '../components/DishImage'
import { PrepCalendarLink, PrepCard } from '../components/PrepCard'
import { RECIPE_BY_ID } from '../data/recipes'
import { potDays } from '../lib/batch'
import { dayLabel } from '../lib/format'
import { candidatesFor, MEAL_TYPES } from '../lib/planner'
import { RandomPick } from '../components/RandomPick'
import { addDays, localIso, lockCount, planForDate, planLabel, planStatus, type SavedPlan } from '../lib/savedPlans'
import type { MealType, Preferences } from '../types'

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
}

function greeting(now: Date) {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Home: today's and tomorrow's meals from whichever plan covers each day, with the prep that goes with them. */
export function HomeView({
  plans,
  prefs,
  onOpen,
  onCreate,
  onOpenPlan,
  onOpenRecipe,
}: {
  plans: SavedPlan[]
  prefs: Preferences
  onOpen: (planId: string, recipeId: string, dayIndex: number, meal: MealType) => void
  /** Starts making a new plan. */
  onCreate: () => void
  onOpenPlan: (id: string) => void
  /** Opens a recipe on its own (not from the plan). */
  onOpenRecipe: (recipeId: string) => void
}) {
  const [now] = useState(() => new Date())
  const today = localIso(now)
  const tomorrow = localIso(addDays(now, 1))
  const forToday = planForDate(plans, today)
  const forTomorrow = planForDate(plans, tomorrow)
  const todayId = forToday?.entry.id
  const tomorrowId = forTomorrow?.entry.id
  // The plans feeding today and tomorrow (one, or two when tomorrow starts another plan).
  const inUse = plans.filter((e) => e.id === todayId || e.id === tomorrowId)
  const next = [...plans].filter((e) => planStatus(e.plan, today) === 'upcoming').sort((a, b) => a.plan.days[0].date.localeCompare(b.plan.days[0].date))[0]
  // The random pick suggests the next meal of the day: breakfast in the morning, lunch until mid-afternoon, then dinner.
  const pickMeal = now.getHours() < 11 ? 'breakfast' : now.getHours() < 15 ? 'lunch' : 'dinner'
  const pickPool = candidatesFor(pickMeal, prefs)
  const drafts = inUse.filter((e) => e.draft)

  const dayCard = (title: string, ref: ReturnType<typeof planForDate>) => {
    const entry = ref?.entry
    const idx = ref?.index ?? -1
    const day = entry?.plan.days[idx]
    return (
      <section className="card home-day" aria-labelledby={`home-${title}`}>
        <div className="section-row">
          <h2 id={`home-${title}`}>{title}</h2>
          <span className="fine">{dayLabel(title === 'Today' ? today : tomorrow, 'long')}</span>
        </div>
        {day && entry ? (
          <ul className="home-meals">
            {MEAL_TYPES.filter((m) => day.meals[m]).map((meal) => {
              const pm = day.meals[meal]!
              const recipe = RECIPE_BY_ID[pm.recipeId]
              if (!recipe) return null
              const pot = pm.leftoverOf === undefined ? potDays(entry.plan, idx, meal) : 0
              return (
                <li key={meal}>
                  <button className={`home-meal${pm.cooked ? ' cooked' : ''}`} onClick={() => onOpen(entry.id, recipe.id, idx, meal)}>
                    <DishImage recipe={recipe} className="home-photo" />
                    <span className="meal-text">
                      <span className="meal-type">
                        {MEAL_LABEL[meal]}
                        {pm.cooked && <span className="meal-badge done">✓ cooked</span>}
                        {pm.leftoverOf !== undefined && <span className="meal-badge">🥡 leftovers</span>}
                        {pot > 1 && <span className="meal-badge">🍲 big pot · {pot} days</span>}
                      </span>
                      <strong>{recipe.name}</strong>
                      <span className="fine">{pm.leftoverOf !== undefined ? 'Just reheat' : `${recipe.minutes} min`}</span>
                    </span>
                    <span className="home-go" aria-hidden>
                      ›
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="home-nothing">
            <p className="fine">
              Nothing planned
              {title === 'Today' ? ' for today' : ' for tomorrow'}.{title === 'Today' && next && ` Your next plan starts ${dayLabel(next.plan.days[0].date, 'long')}.`}
            </p>
            {title === 'Today' || !forToday ? (
              title === 'Today' && (
                <div className="row-actions wrap">
                  <button className="btn btn-primary" onClick={onCreate}>
                    Create new plan
                  </button>
                  {next && (
                    <button className="btn btn-secondary" onClick={() => onOpenPlan(next.id)}>
                      See next plan
                    </button>
                  )}
                </div>
              )
            ) : (
              <button className="link" onClick={onCreate}>
                + Plan from tomorrow
              </button>
            )}
          </div>
        )}
      </section>
    )
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">
            {now.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </div>
          <h1>
            {greeting(now)}
            {prefs.name ? `, ${prefs.name}` : ''}
          </h1>
        </div>
      </header>

      <PrepCard plans={inUse.map((e) => e.plan)} today={today} tomorrow={tomorrow} />
      {dayCard('Today', forToday)}
      {dayCard('Tomorrow', forTomorrow)}

      <RandomPick pool={pickPool} prefs={prefs} onOpen={onOpenRecipe} hint={`We'll pick a ${pickMeal} at random from the dishes that suit your diet and cuisines.`} />

      {drafts.map((e) => {
        const locks = lockCount(e.plan)
        return (
          <button key={e.id} className="card home-nudge" onClick={() => onOpenPlan(e.id)}>
            <span aria-hidden>🔒</span>
            <span>
              <strong>Finish choosing meals for {planLabel(e.plan)}</strong>
              <span className="fine">
                {locks.locked} of {locks.total} meals locked in. Lock them all to accept and save the plan.
              </span>
            </span>
            <span className="home-go" aria-hidden>
              ›
            </span>
          </button>
        )
      })}

      {inUse[0] && <PrepCalendarLink plan={inUse[0].plan} />}
    </div>
  )
}
