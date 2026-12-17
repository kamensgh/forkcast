import { useMemo, useState } from 'react'
import { INGREDIENT_LIST } from '../data/ingredients'
import { useCustom } from '../lib/custom'

/** Search the app's food list, or add any item by name (washing-up liquid, nappies…). */
export function ItemSearch({ onPick, placeholder = 'Add an item…' }: { onPick: (item: { name: string; ingredientId?: string }) => void; placeholder?: string }) {
  const [q, setQ] = useState('')
  const custom = useCustom()
  const s = q.trim()
  const matches = useMemo(() => {
    const low = s.toLowerCase()
    if (!low || !custom) return []
    return INGREDIENT_LIST.filter((i) => i.name.toLowerCase().includes(low)).slice(0, 6)
  }, [s, custom])
  const exact = matches.some((m) => m.name.toLowerCase() === s.toLowerCase())
  const pick = (item: { name: string; ingredientId?: string }) => {
    onPick(item)
    setQ('')
  }
  return (
    <div className="search-wrap">
      <input
        className="input"
        placeholder={placeholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && s && pick(matches[0] && matches[0].name.toLowerCase() === s.toLowerCase() ? { name: matches[0].name, ingredientId: matches[0].id } : { name: s })}
        aria-label={placeholder}
        enterKeyHint="done"
      />
      {s && (
        <div className="suggest">
          {matches.map((i) => (
            <button key={i.id} type="button" onClick={() => pick({ name: i.name, ingredientId: i.id })}>
              {i.name}
            </button>
          ))}
          {!exact && (
            <button type="button" className="suggest-new" onClick={() => pick({ name: s })}>
              + Add “{s}”
            </button>
          )}
        </div>
      )}
    </div>
  )
}
