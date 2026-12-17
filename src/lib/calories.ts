export type Sex = 'female' | 'male'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active'
export type WeightGoal = 'lose' | 'maintain' | 'gain'

const ACTIVITY: Record<Activity, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 }
const ADJUST: Record<WeightGoal, number> = { lose: -500, maintain: 0, gain: 300 }

/** Mifflin–St Jeor estimate of daily calories, rounded to the nearest 50. */
export function estimateCalories(input: {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  activity: Activity
  goal: WeightGoal
}): number {
  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + (input.sex === 'male' ? 5 : -161)
  const kcal = bmr * ACTIVITY[input.activity] + ADJUST[input.goal]
  return Math.max(1200, Math.round(kcal / 50) * 50)
}
