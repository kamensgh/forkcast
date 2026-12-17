import { useSyncExternalStore } from 'react'
import { sharedStore } from './storage'

// The family's own dish photos, kept on this device only.
// A tiny shared store (rather than component state) so every screen updates when a photo is added.
type Photos = Record<string, string>
const store = sharedStore<Photos>('photos', {})
let cache: Photos = store.get() ?? {}
const listeners = new Set<() => void>()
store.subscribe(() => {
  cache = store.get() ?? {}
  listeners.forEach((l) => l())
})

function write(next: Photos): boolean {
  return store.set(next, true)
}

export function useOwnPhotos(): Photos {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => cache,
  )
}

/** Returns false if the device has run out of room for photos. */
export function saveOwnPhoto(recipeId: string, dataUrl: string): boolean {
  return write({ ...cache, [recipeId]: dataUrl })
}

export function removeOwnPhoto(recipeId: string) {
  const next = { ...cache }
  delete next[recipeId]
  write(next)
}

/**
 * Shrinks a phone photo (often 4–12 MB) to a ~60–120 KB JPEG so dozens fit in browser storage.
 */
export async function fileToDataUrl(file: File, maxSide = 900): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.75)
}
