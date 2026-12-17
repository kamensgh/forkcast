import { useState } from 'react'
import type { Supermarket } from '../data/supermarkets'

/**
 * A shop's logo (its website icon, loaded when shown). Falls back to the shop's first letter
 * in its colour when there's no website, the phone is offline, or the icon can't be loaded.
 */
export function StoreLogo({ store, size = 20, className = '' }: { store: Supermarket | undefined; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size, ['--store' as string]: store?.color ?? 'var(--green)', fontSize: Math.round(size * 0.5) }
  if (store?.domain && !failed)
    return (
      <img
        className={`store-logo ${className}`}
        style={style}
        src={`https://www.google.com/s2/favicons?domain=${store.domain}&sz=64`}
        alt=""
        aria-hidden
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  return (
    <span className={`store-logo store-logo-letter ${className}`} style={style} aria-hidden>
      {(store?.name ?? 'S').charAt(0)}
    </span>
  )
}
