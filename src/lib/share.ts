/** Send text or a link with the phone's share menu, falling back to copying it. Returns true if copied. */
export async function shareOrCopy(data: { title: string; text?: string; url?: string }): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share(data)
      return false
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
    }
  }
  await navigator.clipboard?.writeText([data.text, data.url].filter(Boolean).join('\n'))
  return true
}
