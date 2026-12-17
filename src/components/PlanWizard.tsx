import { useEffect, useState, type ComponentType } from 'react'
import { fromIso, overlaps, planLabel, type SavedPlan } from '../lib/savedPlans'
import type { Preferences } from '../types'
import { DaysPicker } from './DaysPicker'
import { CaloriesSection, CookingSection, CuisineSection, DietSection, HouseholdSection, ShopSection, type SectionProps } from './PrefsSections'

type Step = { title: string; hint?: string; body: ComponentType<SectionProps> | 'days' }

const STEPS: Step[] = [
  { title: 'Who are you feeding?', body: HouseholdSection },
  { title: 'Which days should we plan?', hint: "Any days from today on. They don't have to be in a row.", body: 'days' },
  { title: 'What do you like to eat?', body: CuisineSection },
  { title: 'Any dietary needs?', body: DietSection },
  { title: 'Your calorie goal', body: CaloriesSection },
  { title: 'Shop & budget', body: ShopSection },
  { title: 'How do you like to cook?', body: CookingSection },
]

/**
 * The questions behind a plan, ending in the days to plan. Answers start from the family's last ones
 * and become their defaults for next time.
 */
export function PlanWizard({
  initial,
  initialDates = [],
  plans = [],
  onEditExisting,
  onDone,
  onCancel,
  busy,
}: {
  initial: Preferences
  initialDates?: string[]
  /** The family's other plans: days already in one of them are flagged, and the family chooses what to do. */
  plans?: SavedPlan[]
  /** Leave and open an existing plan instead. */
  onEditExisting?: (id: string) => void
  /** Creates the plan. Days that were in other plans are handed over to it (the family agreed). */
  onDone: (prefs: Preferences, dates: string[]) => void
  /** Leaves the wizard from its first step (e.g. back to the list of plans). */
  onCancel?: () => void
  busy?: boolean
}) {
  const [step, setStep] = useState(0)
  const [prefs, setPrefs] = useState(initial)
  const [dates, setDates] = useState(initialDates)
  // Asking what to do about days other plans already cover (shown when leaving the days step).
  const [asking, setAsking] = useState(false)
  const clashes = overlaps(plans, dates)
  const taken = new Set(plans.flatMap((e) => e.plan.days.map((d) => d.date)))
  const pickDates = (next: string[]) => {
    setDates(next)
    setAsking(false)
  }
  const set = (patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch }))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const { title, hint, body: Body } = STEPS[step]
  const last = step === STEPS.length - 1
  const blocked = Body === 'days' && (dates.length === 0 || asking)
  return (
    <div className="onboard">
      <div className="progress">
        {STEPS.map((_, i) => (
          <span key={i} className={i <= step ? 'on' : ''} />
        ))}
      </div>
      <div className="step-count">
        Step {step + 1} of {STEPS.length}
      </div>
      <h2 className="step-title">{title}</h2>
      {hint && <p className="fine step-hint">{hint}</p>}
      <div className="step-body">
        {Body === 'days' ? <DaysPicker dates={dates} onChange={pickDates} taken={taken} /> : <Body prefs={prefs} set={set} />}
        {Body === 'days' && asking && clashes.length > 0 && (
          <div className="clash" role="alert">
            <strong>Some of these days are already planned</strong>
            <ul>
              {clashes.map(({ entry, days }) => (
                <li key={entry.id}>
                  <span>
                    <b>{planLabel(entry.plan)}</b>
                    {entry.draft && ' (not accepted yet)'}
                    <span className="fine">
                      {days.length === entry.plan.days.length ? 'All its days' : `${days.length} of its days`}:{' '}
                      {days.map((d) => fromIso(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })).join(', ')}
                    </span>
                  </span>
                  {onEditExisting && (
                    <button className="btn btn-secondary btn-small" onClick={() => onEditExisting(entry.id)}>
                      Edit this plan
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="fine">
              Replacing takes those days out of the other {clashes.length === 1 ? 'plan' : 'plans'} and gives them to this one. The rest stays.
              {clashes.some((c) => c.days.length === c.entry.plan.days.length) && ' A plan left with no days is deleted.'}
            </p>
            <div className="row-actions wrap">
              <button
                className="btn btn-primary"
                onClick={() => {
                  setAsking(false)
                  setStep(step + 1)
                }}
              >
                Replace those days
              </button>
              <button className="btn btn-ghost" onClick={() => setAsking(false)}>
                Pick other days
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="onboard-nav">
        {step > 0 ? (
          <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : onCancel ? (
          <button className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : (
          <span />
        )}
        <button className="btn btn-primary" disabled={blocked || busy} onClick={() => {
            if (last) onDone(prefs, dates)
            else if (Body === 'days' && clashes.length > 0) setAsking(true)
            else setStep(step + 1)
          }}>
          {busy ? 'Planning…' : last ? 'Create my plan ✨' : asking ? 'Continue' : blocked ? 'Pick at least one day' : 'Continue'}
        </button>
      </div>
    </div>
  )
}
