import { useRef, useState } from 'react'
import { ExternalLink } from './ExternalLink'
import { PHOTOS } from '../data/photos'
import { fileToDataUrl, removeOwnPhoto, saveOwnPhoto, useOwnPhotos } from '../lib/ownPhotos'
import type { Recipe } from '../types'
import { DishImage } from './DishImage'

/** Big photo at the top of a recipe, with its credit and buttons to add or remove your own. */
export function RecipePhoto({ recipe }: { recipe: Recipe }) {
  const own = useOwnPhotos()[recipe.id]
  const stock = PHOTOS[recipe.id]
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const url = await fileToDataUrl(file)
      if (!saveOwnPhoto(recipe.id, url)) setError('This device is out of space for photos. Remove one from another recipe and try again.')
    } catch {
      setError("That file couldn't be read as a photo.")
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="photo-block">
      <DishImage recipe={recipe} className="recipe-hero" />
      <div className="photo-meta">
        {own ? (
          <span className="fine">📷 Your photo</span>
        ) : stock ? (
          <ExternalLink className="fine photo-credit" href={stock.page}>
            Photo: {stock.credit} · {stock.license} · Wikimedia Commons
          </ExternalLink>
        ) : (
          <span className="fine">No photo yet</span>
        )}
        <span className="photo-actions">
          <button className="link" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Saving…' : own ? 'Change photo' : '📷 Add your photo'}
          </button>
          {own && (
            <button className="link danger" onClick={() => removeOwnPhoto(recipe.id)}>
              Remove
            </button>
          )}
        </span>
      </div>
      {error && <div className="warn fine">{error}</div>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  )
}
