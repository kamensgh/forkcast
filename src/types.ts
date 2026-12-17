export type Unit = 'g' | 'ml' | 'pc' | 'slice' | 'clove'

export type Aisle =
  | 'Fruit & Veg'
  | 'Meat & Fish'
  | 'Dairy, Eggs & Chilled'
  | 'Bakery'
  | 'Cupboard'
  | 'Frozen'
  | 'Herbs & Spices'

/** Things a dietary requirement can rule out. */
export type Flag = 'meat' | 'fish' | 'dairy' | 'egg' | 'gluten' | 'nuts' | 'honey'

export interface Ingredient {
  id: string
  name: string
  aisle: Aisle
  unit: Unit
  /** Quantity in one pack as sold (in `unit`). */
  packSize: number
  /** Typical mid-range supermarket price for one pack, GBP. */
  packPrice: number
  flags?: Flag[]
  /** Store-cupboard basics (oil, salt, spices) assumed to be at home. */
  staple?: boolean
}

export type MealType = 'breakfast' | 'lunch' | 'dinner'

export interface RecipeIngredient {
  id: string
  qty: number
}

export interface Recipe {
  id: string
  name: string
  emoji: string
  meal: MealType
  cuisine: string
  minutes: number
  servings: number
  /** Per serving. */
  kcal: number
  protein: number
  ingredients: RecipeIngredient[]
  steps: string[]
  /** Where an imported recipe came from. */
  source?: { url: string; platform: string; author?: string }
}

export type Diet = 'none' | 'vegetarian' | 'vegan' | 'pescatarian'
export type Allergy = 'gluten' | 'dairy' | 'nuts' | 'egg' | 'fish'
export type Goal = 'balanced' | 'high-protein' | 'budget' | 'low-waste'

export interface Preferences {
  name: string
  household: number
  diet: Diet
  allergies: Allergy[]
  dislikes: string[]
  /** Daily calories per person. */
  calories: number
  /** The shop prices and search links are shown for (one of `supermarkets`). */
  supermarket: string
  /** Every shop the household uses. */
  supermarkets: string[]
  /** Weekly grocery budget, GBP. */
  budget: number
  meals: Record<MealType, boolean>
  maxMinutes: number
  /** How much of the week should be Ghanaian food: 1 = only Ghanaian, 0 = only continental. Missing = no preference. */
  ghanaShare?: number
  /** Cuisine ids the family eats (see lib/cuisine). Missing or empty = all of them. */
  cuisines?: string[]
  /** Cook dinner once for this many days (1 = cook every day). */
  batchDays?: number
  goal: Goal
  days: number
}

/** ingredientId -> quantity held, in the ingredient's unit. */
export type Pantry = Record<string, number>

export interface PlannedMeal {
  recipeId: string
  locked?: boolean
  /** Ticked off after cooking. */
  cooked?: boolean
  /** Eating from a big pot cooked on this day (index), so no cooking needed. */
  leftoverOf?: number
}

export interface PlanDay {
  date: string
  meals: Partial<Record<MealType, PlannedMeal>>
}

export interface Plan {
  createdAt: string
  days: PlanDay[]
  /** The saved plan this week was saved as or loaded from (see lib/savedPlans). */
  savedId?: string
}
