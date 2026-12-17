import { describe, expect, it } from 'vitest'
import { clock, findTimers } from './timers'

describe('step timers', () => {
  it('finds times in recipe steps', () => {
    expect(findTimers('Simmer for 15–20 minutes until thick.')).toEqual([{ label: '15–20 minutes', seconds: 1200 }])
    expect(findTimers('Boil the yam 20 mins, then rest 5 min')).toEqual([
      { label: '20 mins', seconds: 1200 },
      { label: '5 min', seconds: 300 },
    ])
    expect(findTimers('Cook the goat for 1 hour')).toEqual([{ label: '1 hour', seconds: 3600 }])
    expect(findTimers('Bake 1½ hrs')).toEqual([{ label: '1½ hrs', seconds: 5400 }])
    expect(findTimers('Add 2 onions and 400g tomatoes')).toEqual([])
  })
  it('formats a countdown', () => {
    expect(clock(65)).toBe('1:05')
    expect(clock(3725)).toBe('1:02:05')
  })
})
