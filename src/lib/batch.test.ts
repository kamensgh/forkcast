import { describe, expect, it } from 'vitest'
import { autoBigPots, clearBigPot, makeBigPot, potDays } from './batch'
import type { Plan } from '../types'

const plan = (): Plan => ({
  createdAt: '',
  days: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((r, i) => ({ date: `2026-12-${14 + i}`, meals: { dinner: { recipeId: r } } })),
})

describe('big pots', () => {
  it('covers the following days with leftovers and can be undone', () => {
    const p = makeBigPot(plan(), 1, 'dinner', 2)
    expect(p.days.map((d) => d.meals.dinner?.recipeId)).toEqual(['a', 'b', 'b', 'b', 'e', 'f', 'g'])
    expect(p.days[2].meals.dinner?.leftoverOf).toBe(1)
    expect(potDays(p, 1, 'dinner')).toBe(3)
    const undone = clearBigPot(p, 1, 'dinner', (d) => ({ recipeId: `new${d}` }))
    expect(undone.days.map((d) => d.meals.dinner?.recipeId)).toEqual(['a', 'b', 'new2', 'new3', 'e', 'f', 'g'])
    expect(potDays(undone, 1, 'dinner')).toBe(1)
  })

  it('applies the setting across the week but keeps locked meals', () => {
    const p = plan()
    p.days[4].meals.dinner = { recipeId: 'party', locked: true }
    const out = autoBigPots(p, { batchDays: 2 })
    expect(out.days.map((d) => d.meals.dinner?.recipeId)).toEqual(['a', 'a', 'c', 'c', 'party', 'f', 'f'])
    expect(out.days.map((d) => d.meals.dinner?.leftoverOf)).toEqual([undefined, 0, undefined, 2, undefined, undefined, 5])
  })
})
