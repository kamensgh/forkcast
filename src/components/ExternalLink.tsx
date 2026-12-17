import type { AnchorHTMLAttributes } from 'react'

/**
 * A link that always opens in a new tab and leaves Forkcast open.
 * target="_blank" alone is ignored by some embedded browsers and home-screen web apps,
 * so it also calls window.open, and falls back to the plain link if a pop-up blocker refuses.
 */
export function ExternalLink({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...rest}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return // let the browser handle modified clicks
        try {
          window.open(href, '_blank', 'noopener,noreferrer')
          e.preventDefault()
        } catch {
          // window.open unavailable: the plain target="_blank" link takes over
        }
      }}
    >
      {children}
    </a>
  )
}
