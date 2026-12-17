import { describe, expect, it } from 'vitest'
import { listFromHash, shareUrl, type ShoppingList } from './lists'

describe('shared list links', () => {
  const list: ShoppingList = {
    id: 'abc',
    store: 'morrisons',
    createdAt: '2026-12-13T10:00:00.000Z',
    items: [
      { key: 'yam', name: 'Puna yam', detail: '2 × 1 kg', price: 7.5, done: true },
      { key: 'u:1', name: 'Milo (400 g) – “big tin” ✓', done: false },
      { key: 'u:2', name: 'Toilet roll', detail: '×2', done: false },
    ],
  }

  it('round-trips through the link, starting un-ticked for the receiver', () => {
    const url = shareUrl(list, 'https://example.test/')
    expect(url).toMatch(/^https:\/\/example\.test\/#list=[A-Za-z0-9_-]+$/)
    const back = listFromHash(url.slice(url.indexOf('#')))!
    expect(back.store).toBe('morrisons')
    expect(back.items.map((i) => [i.name, i.detail, i.price, i.done])).toEqual([
      ['Puna yam', '2 × 1 kg', 7.5, false],
      ['Milo (400 g) – “big tin” ✓', undefined, undefined, false],
      ['Toilet roll', '×2', undefined, false],
    ])
  })

  it('ignores broken or unrelated hashes', () => {
    expect(listFromHash('')).toBeNull()
    expect(listFromHash('#settings')).toBeNull()
    expect(listFromHash('#list=not-json')).toBeNull()
  })
})
