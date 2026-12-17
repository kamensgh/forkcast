import { describe, expect, it } from 'vitest'
import { prepCalendar, prepTasks } from './prep'
import type { Plan } from '../types'

describe('prep reminders', () => {
  const plan: Plan = {
    createdAt: '',
    days: [
      { date: '2026-12-14', meals: { dinner: { recipeId: 'kenkey-fish' } } },
      { date: '2026-12-15', meals: { dinner: { recipeId: 'kenkey-fish', leftoverOf: 0 } } },
    ],
  }
  it('reminds the evening before to thaw, and skips leftover days', () => {
    const tasks = prepTasks(plan)
    const thaw = tasks.find((t) => t.kind === 'tonight' && /freezer/.test(t.title))
    expect(thaw?.when.getDate()).toBe(13)
    expect(thaw?.when.getHours()).toBe(20)
    expect(tasks.every((t) => t.dayIndex === 0)).toBe(true)
  })
  it('makes a valid calendar file', () => {
    const ics = prepCalendar(prepTasks(plan))
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(prepTasks(plan).length)
    expect(ics).toContain('BEGIN:VALARM')
  })
})
