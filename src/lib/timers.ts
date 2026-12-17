/** Cooking times written in a recipe step ("simmer for 15–20 minutes", "1 hour", "1½ hrs"). */
export interface StepTimer {
  label: string
  seconds: number
}

const RE = /(\d+(?:[.,]\d+)?|½)(?:\s*(½))?(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi

const num = (s: string) => (s === '½' ? 0.5 : Number(s.replace(',', '.')))

export function findTimers(step: string): StepTimer[] {
  const out: StepTimer[] = []
  for (const m of step.matchAll(RE)) {
    // For a range ("15–20 minutes") set the timer to the longer end and check early.
    const value = (m[3] ? num(m[3]) : num(m[1])) + (m[2] ? 0.5 : 0)
    const unit = m[4].toLowerCase()
    const mult = unit.startsWith('h') ? 3600 : unit.startsWith('s') ? 1 : 60
    const seconds = Math.round(value * mult)
    if (seconds > 0 && seconds <= 12 * 3600 && !out.some((t) => t.seconds === seconds)) out.push({ label: m[0].trim(), seconds })
  }
  return out
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
