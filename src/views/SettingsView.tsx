import { CuisineManager } from '../components/CuisineManager'
import { FamilyCard } from '../components/FamilyCard'
import { InstallCard } from '../components/InstallCard'
import { CaloriesSection, CookingSection, DietSection, CuisineSection, HouseholdSection, ShopSection } from '../components/PrefsSections'
import { Field } from '../components/ui'
import type { Preferences } from '../types'

export function SettingsView({
  prefs,
  set,
  onApply,
  dirty,
  onReset,
}: {
  prefs: Preferences
  set: (patch: Partial<Preferences>) => void
  onApply: () => void
  dirty: boolean
  onReset: () => void
}) {
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <div className="eyebrow">Your preferences</div>
          <h1>Settings</h1>
        </div>
      </header>
      <FamilyCard />
      <InstallCard />
      <div className="card settings-card">
        <Field label="Your name (optional)">
          <input className="input" value={prefs.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Sam" />
        </Field>
        <HouseholdSection prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <CuisineSection prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <CuisineManager prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <DietSection prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <CaloriesSection prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <ShopSection prefs={prefs} set={set} />
      </div>
      <div className="card settings-card">
        <CookingSection prefs={prefs} set={set} />
      </div>
      {dirty && (
        <div className="sticky-apply">
          <button className="btn btn-primary btn-block" onClick={onApply}>
            Update my plan with these settings
          </button>
        </div>
      )}
      <button
        className="btn btn-ghost btn-block danger"
        onClick={() => {
          if (confirm('Clear your plan, pantry, saved recipes and settings from this device?')) onReset()
        }}
      >
        Reset app
      </button>
    </div>
  )
}
