import { INGREDIENTS } from '../data/ingredients'
import { RECIPE_BY_ID } from '../data/recipes'
import type { MealType, Plan } from '../types'

/** Usual meal times, used to work out when to start cooking. */
export const MEAL_TIME: Record<MealType, [number, number]> = { breakfast: [8, 0], lunch: [13, 0], dinner: [19, 0] }
const TONIGHT: [number, number] = [20, 30]

export interface PrepTask {
  id: string
  when: Date
  /** "tonight" = the evening before the meal; "start" = time to start cooking. */
  kind: 'tonight' | 'start'
  title: string
  meal: MealType
  dayIndex: number
}

// Frozen food that needs a night in the fridge. Fresh meat and fish may be frozen at home, so they get an "if frozen" reminder.
const THAW_ALWAYS = new Set(['tilapia', 'kenkey', 'kontomire', 'corndough'])

const at = (date: string, [h, m]: [number, number], dayOffset = 0) => {
  const d = new Date(`${date}T00:00:00`)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(h, m, 0, 0)
  return d
}

const short = (name: string) => name.split(/[(,–]/)[0].trim().toLowerCase()

/** Everything to remember for the week: thawing and overnight jobs the evening before, and when to start long cooks. */
export function prepTasks(plan: Plan): PrepTask[] {
  const tasks: PrepTask[] = []
  plan.days.forEach((day, di) => {
    for (const meal of ['breakfast', 'lunch', 'dinner'] as MealType[]) {
      const pm = day.meals[meal]
      const recipe = pm && RECIPE_BY_ID[pm.recipeId]
      if (!pm || !recipe || pm.leftoverOf !== undefined) continue
      const dish = recipe.name
      const thawSure = recipe.ingredients.filter((ri) => THAW_ALWAYS.has(ri.id)).map((ri) => short(INGREDIENTS[ri.id].name))
      const thawMaybe = recipe.ingredients
        .filter((ri) => !THAW_ALWAYS.has(ri.id) && INGREDIENTS[ri.id]?.aisle === 'Meat & Fish' && !['ham', 'prawns', 'smokedfish', 'chorizo'].includes(ri.id))
        .map((ri) => short(INGREDIENTS[ri.id].name))
      const eve = at(day.date, TONIGHT, -1)
      if (thawSure.length) tasks.push({ id: `${di}-${meal}-thaw`, when: eve, kind: 'tonight', meal, dayIndex: di, title: `Take the ${thawSure.join(' and ')} out of the freezer for ${dish}` })
      if (thawMaybe.length) tasks.push({ id: `${di}-${meal}-meat`, when: eve, kind: 'tonight', meal, dayIndex: di, title: `If they're frozen, move the ${thawMaybe.join(' and ')} to the fridge for ${dish}` })
      if (recipe.steps.some((s) => /overnight|the night before|marinate/i.test(s))) {
        tasks.push({ id: `${di}-${meal}-overnight`, when: eve, kind: 'tonight', meal, dayIndex: di, title: `Get ${dish} started tonight (it needs the night)` })
      }
      if (recipe.minutes >= 40) {
        const when = at(day.date, MEAL_TIME[meal])
        when.setMinutes(when.getMinutes() - recipe.minutes)
        tasks.push({ id: `${di}-${meal}-start`, when, kind: 'start', meal, dayIndex: di, title: `Start cooking ${dish} (${recipe.minutes} min)` })
      }
    }
  })
  return tasks.sort((a, b) => a.when.getTime() - b.when.getTime())
}

const pad = (n: number) => String(n).padStart(2, '0')
const icsTime = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const esc = (s: string) => s.replace(/[;,\\]/g, (c) => `\\${c}`)

/** A calendar file: each task becomes a 10-minute event with an alert, in the phone's own time zone. */
export function prepCalendar(tasks: PrepTask[]): string {
  const stamp = `${icsTime(new Date())}`
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Forkcast//Prep reminders//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Forkcast prep']
  for (const t of tasks) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:larder-${t.id}-${icsTime(t.when)}@larder`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsTime(t.when)}`,
      'DURATION:PT10M',
      `SUMMARY:${esc((t.kind === 'tonight' ? '🌙 ' : '🍳 ') + t.title)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(t.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}
