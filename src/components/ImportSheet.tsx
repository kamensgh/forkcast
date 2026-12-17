import { useState } from 'react'
import { newId, saveIngredient } from '../lib/custom'
import type { ImportedRecipe } from '../lib/importParse'
import type { Recipe } from '../types'
import { Sheet } from './ui'

export interface ImportResult {
  draft: Recipe
  image?: string
  newFoods: number
}

const PLATFORM_NAME: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', pinterest: 'Pinterest', x: 'X', web: 'the web', text: 'pasted text' }

/** Paste a TikTok / Instagram / YouTube / recipe-site link (or the caption) and get a recipe to check and save. */
export function ImportSheet({ initialUrl = '', onClose, onImported, onWriteOwn }: { initialUrl?: string; onClose: () => void; onImported: (r: ImportResult) => void; onWriteOwn: () => void }) {
  const [url, setUrl] = useState(initialUrl)
  const [text, setText] = useState('')
  const [showText, setShowText] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(showText && text.trim() ? { text } : { url }) })
      const body = (await res.json().catch(() => ({}))) as {
        recipe?: ImportedRecipe
        image?: string
        source?: { platform: string; author?: string; url?: string }
        error?: string
        message?: string
      }
      if (!res.ok || !body.recipe) {
        if (body.error === 'need-text') setShowText(true)
        setError(body.message ?? (res.status === 404 ? 'Importing only works on the live site, not this preview.' : 'Something went wrong. Try again.'))
        return
      }
      const r = body.recipe
      let newFoods = 0
      // Foods we don't stock yet become the family's own foods, so the recipe can be priced.
      const ingredients = r.ingredients.map((i) => {
        if (i.id) return { id: i.id, qty: i.qty }
        const id = newId('food', i.name)
        saveIngredient({ id, name: i.name, aisle: i.newFood!.aisle, unit: i.newFood!.unit, packSize: i.newFood!.packSize, packPrice: i.newFood!.packPrice, flags: i.newFood!.flags.length ? i.newFood!.flags : undefined })
        newFoods++
        return { id, qty: i.qty }
      })
      onImported({
        draft: {
          id: newId('custom', r.name),
          name: r.name,
          emoji: r.emoji,
          meal: r.meal,
          cuisine: r.cuisine,
          minutes: r.minutes,
          servings: r.servings,
          kcal: r.kcal,
          protein: r.protein,
          ingredients,
          steps: r.steps,
          source: body.source?.url ? { url: body.source.url, platform: PLATFORM_NAME[body.source.platform] ?? body.source.platform, author: body.source.author } : undefined,
        },
        image: body.image,
        newFoods,
      })
    } catch {
      setError("Couldn't reach Forkcast. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  const ready = showText ? text.trim().length > 20 : /^https?:\/\/\S+\.\S+/.test(url.trim())
  return (
    <Sheet open onClose={onClose} title="Add a recipe">
      <div className="sheet-body">
        <h2>Add a recipe</h2>
        <div className="import-box">
          <strong>Import from a link</strong>
          <p className="fine">TikTok, Instagram, YouTube, Facebook or any recipe website. We read the recipe and match it to your shops.</p>
          {!showText ? (
            <input className="input" type="url" inputMode="url" placeholder="Paste a link…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Recipe link" />
          ) : (
            <textarea className="input" rows={7} placeholder="Paste the caption or description with the ingredients…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Recipe text" />
          )}
          {error && <div className="warn">{error}</div>}
          <button className="btn btn-primary btn-lg" disabled={!ready || busy} onClick={run}>
            {busy ? 'Reading the recipe…' : 'Import recipe'}
          </button>
          <button className="link" onClick={() => setShowText(!showText)}>
            {showText ? 'Use a link instead' : 'Or paste the caption / recipe text'}
          </button>
        </div>
        <div className="or-line">
          <span>or</span>
        </div>
        <button className="btn btn-secondary btn-lg" onClick={onWriteOwn}>
          ✏️ Write it myself
        </button>
        <p className="fine">Tip: on Android, once Forkcast is installed you can share a video straight to Forkcast from TikTok or Instagram.</p>
      </div>
    </Sheet>
  )
}
