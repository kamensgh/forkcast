import { useState } from 'react'
import { newId, saveIngredient } from '../lib/custom'
import type { Aisle, Flag, Ingredient, Unit } from '../types'
import { Chip, Field } from './ui'

const AISLES: Aisle[] = ['Fruit & Veg', 'Meat & Fish', 'Dairy, Eggs & Chilled', 'Bakery', 'Cupboard', 'Frozen', 'Herbs & Spices']
const UNITS: { id: Unit; label: string }[] = [
  { id: 'g', label: 'grams (g)' },
  { id: 'ml', label: 'millilitres (ml)' },
  { id: 'pc', label: 'pieces / items' },
]
const CONTAINS: { id: Flag; label: string }[] = [
  { id: 'meat', label: 'Meat' },
  { id: 'fish', label: 'Fish / seafood' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'egg', label: 'Egg' },
  { id: 'gluten', label: 'Gluten / wheat' },
  { id: 'nuts', label: 'Nuts / groundnuts' },
]

/** Adds a food the app doesn't know yet (e.g. "Agushi", "Dried herrings") so it can go in recipes and the pantry. */
export function NewFoodForm({ initialName = '', onSaved, onCancel }: { initialName?: string; onSaved: (ing: Ingredient) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName)
  const [aisle, setAisle] = useState<Aisle>('Cupboard')
  const [unit, setUnit] = useState<Unit>('g')
  const [packSize, setPackSize] = useState('500')
  const [packPrice, setPackPrice] = useState('2.00')
  const [flags, setFlags] = useState<Flag[]>([])
  const [staple, setStaple] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const size = Number(packSize)
    const price = Number(packPrice)
    if (!name.trim()) return setError('Give the food a name.')
    if (!(size > 0)) return setError('Pack size must be more than 0.')
    if (!(price >= 0)) return setError('Enter a price (0 is fine if you grow it or already have it).')
    const ing: Ingredient = {
      id: newId('food', name),
      name: name.trim(),
      aisle,
      unit,
      packSize: size,
      packPrice: Math.round(price * 100) / 100,
      ...(flags.length ? { flags } : {}),
      ...(staple ? { staple: true } : {}),
    }
    if (!saveIngredient(ing)) return setError('This device is out of storage space.')
    onSaved(ing)
  }

  return (
    <div className="card new-food">
      <strong className="form-title">New food</strong>
      <Field label="Name">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Agushi (melon seeds)" autoFocus />
      </Field>
      <Field label="Where is it in the shop?">
        <select className="input" value={aisle} onChange={(e) => setAisle(e.target.value as Aisle)}>
          {AISLES.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </Field>
      <Field label="Measured in">
        <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
          {UNITS.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="form-row">
        <Field label={`Pack size (${unit === 'pc' ? 'items' : unit})`}>
          <input className="input" type="number" inputMode="decimal" min="0" value={packSize} onChange={(e) => setPackSize(e.target.value)} />
        </Field>
        <Field label="Pack price (£)">
          <input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={packPrice} onChange={(e) => setPackPrice(e.target.value)} />
        </Field>
      </div>
      <Field label="Contains" hint="Used to keep it out of plans for anyone who can't eat it.">
        <div className="chips">
          {CONTAINS.map((c) => (
            <Chip key={c.id} active={flags.includes(c.id)} onClick={() => setFlags(flags.includes(c.id) ? flags.filter((f) => f !== c.id) : [...flags, c.id])}>
              {c.label}
            </Chip>
          ))}
        </div>
      </Field>
      <label className="check-row">
        <input type="checkbox" checked={staple} onChange={(e) => setStaple(e.target.checked)} />
        <span>It's a cupboard basic we always have (like salt or spices), so leave it off the shopping list</span>
      </label>
      {error && <div className="warn fine">{error}</div>}
      <div className="row-actions">
        <button type="button" className="btn btn-primary" onClick={save}>
          Save food
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
