import { useState } from 'react'
import { PHOTOS } from '../data/photos'
import { useOwnPhotos } from '../lib/ownPhotos'
import type { Recipe } from '../types'

/** The family's own photo if there is one, else the Wikimedia photo, else the emoji. */
export function DishImage({ recipe, className }: { recipe: Recipe; className: string }) {
  const own = useOwnPhotos()[recipe.id]
  const [failed, setFailed] = useState<string | null>(null)
  const src = own ?? PHOTOS[recipe.id]?.src
  const show = src && failed !== src
  return (
    <span className={`${className}${show ? ' has-photo' : ''}`} aria-hidden="true">
      {show ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} /> : recipe.emoji}
    </span>
  )
}
