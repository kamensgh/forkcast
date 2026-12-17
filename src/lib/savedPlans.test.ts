import { describe, expect, it } from 'vitest'
import type { Plan } from '../types'
import { autoBigPots } from './batch'
import { generatePlan } from './planner'
import { lockCount, mondayOf, planForDate, planLabel, planStatus, type SavedPlan } from './savedPlans'

const plan = (dates: string[], locked = false): Plan => ({
  createdAt: '',
  days: dates.map((date) => ({ date, meals: { dinner: { recipeId: 'jollof-chicken', locked } } })),
})

describe('plans', () => {
  it('finds the Monday of any day', () => {
    expect(mondayOf(new Date('2026-12-16T09:00:00')).getDate()).toBe(14)
    expect(mondayOf(new Date('2026-12-20T09:00:00')).getDate()).toBe(14)
    expect(mondayOf(new Date('2026-12-21T09:00:00')).getDate()).toBe(21)
  })
  it('labels a plan by its dates', () => {
    expect(planLabel(plan(['2026-12-14', '2026-12-15', '2026-12-16']))).toBe('Mon 14 – Wed 16 Dec')
    expect(planLabel(plan(['2026-12-21', '2026-12-22', '2026-12-25']))).toBe('3 days · 21–25 Dec')
    expect(planLabel(plan(['2026-12-30', '2026-12-31', '2027-01-01']))).toBe('Wed 30 Dec – Fri 1 Jan')
  })
  it('knows whether a plan is on now, upcoming or past', () => {
    expect(planStatus(plan(['2026-12-16']), '2026-12-16')).toBe('now')
    expect(planStatus(plan(['2026-12-21']), '2026-12-16')).toBe('upcoming')
    expect(planStatus(plan(['2026-12-01']), '2026-12-16')).toBe('past')
  })
  it('feeds a date from an accepted plan before a draft', () => {
    const accepted: SavedPlan = { id: 'a', savedAt: '2026-12-01', plan: plan(['2026-12-16']) }
    const draft: SavedPlan = { id: 'd', savedAt: '2026-12-10', plan: plan(['2026-12-15', '2026-12-16']), draft: true }
    expect(planForDate([draft, accepted], '2026-12-16')).toEqual({ entry: accepted, index: 0 })
    expect(planForDate([draft, accepted], '2026-12-15')).toEqual({ entry: draft, index: 0 })
    expect(planForDate([draft, accepted], '2026-12-17')).toBeNull()
  })
  it('counts locked meals', () => {
    expect(lockCount(plan(['2026-12-14', '2026-12-15'], true))).toEqual({ total: 2, locked: 2 })
  })
})

describe('plans on picked days', () => {
  const prefs = {
    household: 2, meals: { breakfast: true, lunch: true, dinner: true }, days: 7, calories: 2000, diet: 'none', allergies: [], dislikes: [],
    goal: 'balanced', budget: 70, supermarket: 'tesco', supermarkets: ['tesco'], maxMinutes: 60, name: '',
  } as unknown as Parameters<typeof generatePlan>[0]
  it('plans exactly the picked dates', () => {
    const p = generatePlan(prefs, {}, { dates: ['2026-12-21', '2026-12-22', '2026-12-25'], seed: 1 })
    expect(p.days.map((d) => d.date)).toEqual(['2026-12-21', '2026-12-22', '2026-12-25'])
    expect(p.days.every((d) => d.meals.dinner && d.meals.lunch && d.meals.breakfast)).toBe(true)
  })
  it("doesn't carry big-pot leftovers over a gap in the days", () => {
    const p = autoBigPots(generatePlan(prefs, {}, { dates: ['2026-12-21', '2026-12-23'], seed: 2 }), { batchDays: 2 })
    expect(p.days[1].meals.dinner?.leftoverOf).toBeUndefined()
    const q = autoBigPots(generatePlan(prefs, {}, { dates: ['2026-12-21', '2026-12-22'], seed: 2 }), { batchDays: 2 })
    expect(q.days[1].meals.dinner?.leftoverOf).toBe(0)
  })
})

describe('removing a meal', () => {
  it('leaves a big pot’s leftover days as ordinary meals', async () => {
    const { makeBigPot, removeMeal } = await import('./batch')
    const p = makeBigPot(plan(['2026-12-21', '2026-12-22', '2026-12-23']), 0, 'dinner', 2)
    const cut = removeMeal(p, 0, 'dinner')
    expect(cut.days[0].meals.dinner).toBeUndefined()
    expect(cut.days[1].meals.dinner?.leftoverOf).toBeUndefined()
    expect(cut.days[2].meals.dinner?.recipeId).toBe('jollof-chicken')
    const mid = removeMeal(p, 1, 'dinner')
    expect(mid.days[0].meals.dinner?.leftoverOf).toBeUndefined()
    expect(mid.days[2].meals.dinner?.leftoverOf).toBeUndefined()
  })
})

describe('handing days to a new plan', () => {
  it('drops the days, keeps leftovers pointing at the right day', async () => {
    const { withoutDates, overlaps } = await import('./savedPlans')
    const { makeBigPot } = await import('./batch')
    const p = makeBigPot(plan(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']), 2, 'dinner', 1)
    const cut = withoutDates(p, new Set(['2026-12-21']))
    expect(cut.days.map((d) => d.date)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24'])
    expect(cut.days[2].meals.dinner?.leftoverOf).toBe(1)
    const noPot = withoutDates(p, new Set(['2026-12-23']))
    expect(noPot.days[2].meals.dinner?.leftoverOf).toBeUndefined()
    const e: SavedPlan = { id: 'a', savedAt: '', plan: p }
    expect(overlaps([e], ['2026-12-20', '2026-12-22'])).toEqual([{ entry: e, days: ['2026-12-22'] }])
  })
})
