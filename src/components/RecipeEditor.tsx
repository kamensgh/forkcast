import { useMemo, useRef, useState } from 'react'
import { INGREDIENT_LIST, INGREDIENTS } from '../data/ingredients'
import { addCuisine, cuisineById, cuisineOf, moveRecipe, useCuisines } from '../lib/cuisine'
import { deleteRecipe, newId, saveRecipe } from '../lib/custom'
import { fileToDataUrl, removeOwnPhoto, saveOwnPhoto, useOwnPhotos } from '../lib/ownPhotos'
import type { MealType, Recipe } from '../types'
import { NewFoodForm } from './NewFoodForm'
import { Chip, Field, Sheet, Stepper } from './ui'

const EMOJIS = ['🍲', '🍛', '🍚', '🥘', '🍗', '🐟', '🥩', '🍝', '🍜', '🥗', '🍳', '🥣', '🌯', '🍔', '🫘', '🍠', '🥔', '🍞', '🍢', '🥜']
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner']
const TIMES = [15, 30, 45, 60, 90]
const timeLabel = (m: number) => (m === 60 ? '1 hour' : m === 90 ? '1½ hours' : m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`)
const NEW_CUISINE = '__new'
const unitLabel = (id: string) => {
  const u = INGREDIENTS[id]?.unit
  return u === 'pc' ? 'items' : u === 'slice' ? 'slices' : u === 'clove' ? 'cloves' : (u ?? '')
}

interface Row {
  id: string
  qty: string
}

/** Create or edit one of the family's own recipes. */
export function RecipeEditor({
  initial,
  draft,
  note,
  onClose,
  onSaved,
}: {
  initial?: Recipe
  /** `initial` is a new recipe to check (e.g. imported), not one being edited. */
  draft?: boolean
  note?: string
  onClose: () => void
  onSaved: (id: string | null) => void
}) {
  const editing = !!initial && !draft
  const [name, setName] = useState(initial?.name ?? '')
  const [emoji, setEmoji] = useState(initial?.emoji ?? '🍲')
  const [meal, setMeal] = useState<MealType>(initial?.meal ?? 'dinner')
  const cuisines = useCuisines()
  // The cuisine is picked from the list (the same one Discover and the planner use).
  const startCuisine = initial ? cuisineOf(initial) : 'ghanaian'
  const [cuisineId, setCuisineId] = useState(startCuisine)
  const [addingCuisine, setAddingCuisine] = useState<string | null>(null)
  const [servings, setServings] = useState(initial?.servings ?? 2)
  const [minutes, setMinutes] = useState(initial?.minutes ?? 45)
  // Photo: undefined = keep whatever is saved, null = remove it, a data URL = the new one.
  const saved = useOwnPhotos()[initial?.id ?? '']
  const [photo, setPhoto] = useState<string | null | undefined>(undefined)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const shownPhoto = photo === undefined ? saved : photo
  // Fixed once chosen, so saving again (e.g. after a photo error) doesn't make a second copy.
  const idRef = useRef(initial?.id)
  const [kcal, setKcal] = useState(String(initial?.kcal ?? 600))
  const [protein, setProtein] = useState(String(initial?.protein ?? 25))
  const [rows, setRows] = useState<Row[]>(initial?.ingredients.map((ri) => ({ id: ri.id, qty: String(ri.qty) })) ?? [])
  const [steps, setSteps] = useState(initial?.steps.join('\n') ?? '')
  const [q, setQ] = useState('')
  const [newFood, setNewFood] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return INGREDIENT_LIST.filter((i) => i.name.toLowerCase().includes(s) && !rows.some((r) => r.id === i.id)).slice(0, 6)
  }, [q, rows])

  const addRow = (id: string) => {
    const ing = INGREDIENTS[id]
    const qty = ing.staple ? 1 : ing.unit === 'pc' ? 1 : Math.min(ing.packSize, 200)
    setRows([...rows, { id, qty: String(qty) }])
    setQ('')
  }

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    setError(null)
    try {
      setPhoto(await fileToDataUrl(file))
    } catch {
      setError("That file couldn't be read as a photo.")
    } finally {
      setPhotoBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const confirmNewCuisine = () => {
    const id = addingCuisine !== null ? addCuisine(addingCuisine) : null
    if (id) setCuisineId(id)
    setAddingCuisine(null)
  }

  const save = () => {
    const ingredients = rows.map((r) => ({ id: r.id, qty: Number(r.qty) })).filter((ri) => ri.qty > 0 && INGREDIENTS[ri.id])
    if (!name.trim()) return setError('Give the recipe a name.')
    if (!ingredients.length) return setError('Add at least one ingredient with an amount.')
    if (!(Number(kcal) > 0)) return setError('Add a rough calorie number per serving (a guess is fine).')
    const recipe: Recipe = {
      id: (idRef.current ??= newId('custom', name)),
      name: name.trim(),
      emoji,
      meal,
      // Unchanged cuisine keeps its original label (e.g. "Chinese" within Asian).
      cuisine: initial && cuisineId === startCuisine ? initial.cuisine : (cuisineById(cuisineId)?.name ?? 'Everyday'),
      minutes,
      servings,
      kcal: Math.round(Number(kcal)),
      protein: Math.max(0, Math.round(Number(protein) || 0)),
      ingredients,
      steps: steps.split('\n').map((s) => s.trim()).filter(Boolean),
      source: initial?.source,
    }
    if (!saveRecipe(recipe)) return setError('This device is out of storage space.')
    // A recipe the family had moved between cuisines: the dropdown is now the say.
    if (initial && cuisines.assign[initial.id] && cuisineId !== startCuisine) moveRecipe(recipe.id, cuisineId)
    if (photo === null) removeOwnPhoto(recipe.id)
    else if (photo && !saveOwnPhoto(recipe.id, photo)) {
      // The recipe saved; only the photo didn't fit.
      setError("Recipe saved, but there's no room left for the photo. Remove a photo from another recipe and add it again.")
      return
    }
    onSaved(recipe.id)
  }

  return (
    <Sheet open onClose={onClose} title={editing ? 'Edit recipe' : 'New recipe'}>
      <div className="sheet-body">
        <h2>{editing ? 'Edit recipe' : draft ? 'Check the recipe' : 'Add your own recipe'}</h2>
        {note && <div className="pot-note">{note}</div>}

        <Field label="Recipe name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mum's abunuabunu" />
        </Field>

        <Field label="Photo">
          <div className="photo-pick">
            <span className="photo-preview">{shownPhoto ? <img src={shownPhoto} alt="" /> : <span aria-hidden>{emoji}</span>}</span>
            <span className="photo-pick-actions">
              <button type="button" className="btn btn-secondary" disabled={photoBusy} onClick={() => fileInput.current?.click()}>
                {photoBusy ? 'Loading…' : shownPhoto ? 'Change photo' : '📷 Upload a photo'}
              </button>
              {shownPhoto && (
                <button type="button" className="link danger" onClick={() => setPhoto(null)}>
                  Remove photo
                </button>
              )}
              <span className="fine">{shownPhoto ? 'Shown on your plan and in Discover.' : 'From your camera or gallery.'}</span>
            </span>
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </div>
          {!shownPhoto && (
            <>
              <div className="fine emoji-label">No photo? Pick an emoji instead:</div>
              <div className="emoji-pick">
                {EMOJIS.map((e) => (
                  <button key={e} type="button" className={e === emoji ? 'on' : ''} onClick={() => setEmoji(e)} aria-label={`Use ${e}`} aria-pressed={e === emoji}>
                    {e}
                  </button>
                ))}
              </div>
            </>
          )}
        </Field>

        <Field label="Meal">
          <div className="chips">
            {MEALS.map((m) => (
              <Chip key={m} active={meal === m} onClick={() => setMeal(m)}>
                {m[0].toUpperCase() + m.slice(1)}
              </Chip>
            ))}
          </div>
        </Field>

        <div className="form-row">
          <Field label="Cuisine">
            {addingCuisine !== null ? (
              <div className="inline-add">
                <input
                  className="input"
                  autoFocus
                  value={addingCuisine}
                  onChange={(e) => setAddingCuisine(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), confirmNewCuisine())}
                  placeholder="e.g. Nigerian"
                  aria-label="New cuisine name"
                  maxLength={30}
                />
                <button type="button" className="btn btn-secondary btn-small" onClick={confirmNewCuisine} disabled={!addingCuisine.trim()}>
                  Add
                </button>
                <button type="button" className="link" onClick={() => setAddingCuisine(null)}>
                  Cancel
                </button>
              </div>
            ) : (
              <select className="input select" value={cuisineId} onChange={(e) => (e.target.value === NEW_CUISINE ? setAddingCuisine('') : setCuisineId(e.target.value))}>
                {cuisines.list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value={NEW_CUISINE}>+ New cuisine…</option>
              </select>
            )}
          </Field>
          <Field label="Time">
            <select className="input select" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {(TIMES.includes(minutes) ? TIMES : [...TIMES, minutes].sort((a, b) => a - b)).map((m) => (
                <option key={m} value={m}>
                  {timeLabel(m)}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="This recipe serves">
          <Stepper value={servings} onChange={setServings} min={1} max={12} format={(v) => `${v} ${v === 1 ? 'person' : 'people'}`} />
        </Field>

        <div className="form-row">
          <Field label="Calories per serving">
            <input className="input" type="number" inputMode="numeric" min="0" value={kcal} onChange={(e) => setKcal(e.target.value)} />
          </Field>
          <Field label="Protein (g)">
            <input className="input" type="number" inputMode="numeric" min="0" value={protein} onChange={(e) => setProtein(e.target.value)} />
          </Field>
        </div>
        <p className="fine">A rough guess is fine: most main meals are 500–800 kcal a plate. The planner adjusts portions to your calorie goal.</p>

        <Field label={`Ingredients (for ${servings} ${servings === 1 ? 'person' : 'people'})`}>
          {rows.length > 0 && (
            <ul className="ing-edit">
              {rows.map((r, i) => (
                <li key={r.id}>
                  <span className="ing-name">{INGREDIENTS[r.id]?.name ?? r.id}</span>
                  <input
                    className="input qty"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={r.qty}
                    aria-label={`Amount of ${INGREDIENTS[r.id]?.name}`}
                    onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                  />
                  <span className="fine unit">{unitLabel(r.id)}</span>
                  <button type="button" className="icon-btn" aria-label={`Remove ${INGREDIENTS[r.id]?.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {newFood !== null ? (
            <NewFoodForm
              initialName={newFood}
              onCancel={() => setNewFood(null)}
              onSaved={(ing) => {
                setNewFood(null)
                addRow(ing.id)
              }}
            />
          ) : (
            <div className="search-wrap">
              <input className="input" placeholder="Search to add an ingredient…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search ingredients" />
              {q.trim() && (
                <div className="suggest">
                  {matches.map((i) => (
                    <button key={i.id} type="button" onClick={() => addRow(i.id)}>
                      {i.name}
                    </button>
                  ))}
                  <button type="button" className="suggest-new" onClick={() => setNewFood(q.trim())}>
                    + Add “{q.trim()}” as a new food
                  </button>
                </div>
              )}
            </div>
          )}
        </Field>

        <Field label="Method" hint="One step per line.">
          <textarea className="input" rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'Wash and season the meat.\nCook down the tomatoes and pepper.\n…'} />
        </Field>

        {error && <div className="warn">{error}</div>}
        <div className="row-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={save}>
            {editing ? 'Save changes' : 'Save recipe'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
        </div>

        {editing && initial && (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span className="fine">Delete “{initial.name}” for good? It will be swapped out of your plan.</span>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-fav"
                    onClick={() => {
                      deleteRecipe(initial.id)
                      onSaved(null)
                    }}
                  >
                    Yes, delete it
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="link danger" onClick={() => setConfirmDelete(true)}>
                Delete this recipe
              </button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
