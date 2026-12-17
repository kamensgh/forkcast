import type { SwapOption } from '../lib/planner'
import { DishImage } from './DishImage'
import { portionKcal } from '../lib/portion'
import { gbp } from '../lib/shopping'
import type { MealType } from '../types'
import { Sheet } from './ui'

export function SwapSheet({
  open,
  meal,
  day,
  options,
  onPick,
  onClose,
  calories,
}: {
  open: boolean
  meal: MealType
  day: string
  options: SwapOption[]
  onPick: (recipeId: string) => void
  onClose: () => void
  calories: number
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Swap meal">
      <div className="sheet-body">
        <div className="eyebrow">{day}</div>
        <h2>Swap {meal}</h2>
        <p className="fine">Sorted by best fit for the rest of your week, so ingredients you're already buying get used up.</p>
        <ul className="swap-list">
          {options.map((o, i) => (
            <li key={o.recipe.id}>
              <button onClick={() => onPick(o.recipe.id)}>
                <DishImage recipe={o.recipe} className="swap-emoji" />
                <span className="swap-main">
                  <strong>{o.recipe.name}</strong>
                  <span>
                    {portionKcal(o.recipe, { calories })} kcal · {o.recipe.minutes} min{i === 0 ? ' · Best match' : ''}
                  </span>
                </span>
                <span className={`delta ${o.costDelta <= 0.005 ? 'delta-good' : 'delta-bad'}`}>
                  {Math.abs(o.costDelta) < 0.005 ? '±£0' : `${o.costDelta > 0 ? '+' : '−'}${gbp(Math.abs(o.costDelta))}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
