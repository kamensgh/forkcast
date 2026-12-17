export function dayLabel(iso: string, style: 'short' | 'long' = 'short') {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('en-GB', style === 'short' ? { weekday: 'short', day: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'short' })
}
