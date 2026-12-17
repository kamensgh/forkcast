// POST /api/import  { url?: string, text?: string }
// Reads a recipe from a link (recipe sites, TikTok, YouTube, Instagram, Facebook…) or pasted caption text,
// and returns it structured and matched to Forkcast's food list.
import { generateText } from 'ai'
import { catalogue, isPublicUrl, parseModelReply, platformOf, readPage, recipeText, SYSTEM_PROMPT, youtubeDescription, type Platform } from '../src/lib/importParse.js'

export const config = { maxDuration: 60 }

const UA = 'Mozilla/5.0 (compatible; ForkcastRecipeImport/1.0; +https://larder-seven-rosy.vercel.app)'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function get(url: string, accept = 'text/html'): Promise<Response | null> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept, 'accept-language': 'en-GB,en;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(12000) })
    // Redirects can lead somewhere private: check where we ended up.
    if (!res.ok || !isPublicUrl(res.url || url)) return null
    return res
  } catch {
    return null
  }
}

async function readText(res: Response, max = 2_000_000): Promise<string> {
  const text = await res.text()
  return text.slice(0, max)
}

/** A small copy of the post's picture, so the recipe has a photo even after the link expires. */
async function thumbnail(src?: string): Promise<string | undefined> {
  if (!src || !isPublicUrl(src)) return undefined
  const res = await get(src, 'image/*')
  const type = res?.headers.get('content-type') ?? ''
  if (!res || !type.startsWith('image/')) return undefined
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > 600_000) return undefined
  return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`
}

interface Source {
  platform: Platform | 'text'
  text: string
  title?: string
  author?: string
  image?: string
}

async function fromUrl(url: URL): Promise<Source | { error: string }> {
  const platform = platformOf(url)
  if (platform === 'tiktok') {
    // TikTok's public embed API gives the caption, author and cover picture.
    const res = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url.href)}`, 'application/json')
    const o = res ? ((await res.json().catch(() => null)) as { title?: string; author_name?: string; thumbnail_url?: string } | null) : null
    if (o?.title) return { platform, text: o.title, title: o.title.slice(0, 80), author: o.author_name, image: o.thumbnail_url }
  }
  const res = await get(url.href)
  if (!res) return { error: 'blocked' }
  const html = await readText(res)
  const page = readPage(html)
  if (page.recipe) return { platform, text: recipeText(page.recipe), title: page.recipe.name ?? page.title, image: page.image }
  if (platform === 'youtube') {
    const desc = youtubeDescription(html)
    if (desc) return { platform, text: `Title: ${page.title ?? ''}\n\n${desc}`, title: page.title, image: page.image }
  }
  const social = platform !== 'web'
  const text = social ? [page.title, page.description].filter(Boolean).join('\n\n') : [page.title, page.description, page.text].filter(Boolean).join('\n\n')
  // Instagram and Facebook usually show a log-in page to servers, with no caption.
  if (text.replace(/\s+/g, ' ').length < (social ? 60 : 200) || /log ?in|sign up to see/i.test(page.title ?? '')) return { error: 'blocked' }
  return { platform, text, title: page.title, image: page.image }
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as { url?: string; text?: string }
  let source: Source
  if (body.text && body.text.trim().length > 20) {
    source = { platform: 'text', text: body.text.slice(0, 15000) }
  } else if (body.url) {
    const url = isPublicUrl(body.url)
    if (!url) return json({ error: 'bad-url', message: "That doesn't look like a web link." }, 400)
    const got = await fromUrl(url)
    if ('error' in got)
      return json(
        { error: 'need-text', platform: platformOf(url), message: "We couldn't read that post (the site hides it from apps). Open it, copy the caption or description, and paste it here instead." },
        422,
      )
    source = got
  } else {
    return json({ error: 'empty', message: 'Paste a link or the recipe text.' }, 400)
  }

  let reply: string
  try {
    const result = await generateText({
      model: 'anthropic/claude-haiku-5.5',
      system: SYSTEM_PROMPT,
      prompt: `CATALOGUE:\n${catalogue()}\n\nSOURCE (${source.platform}${source.author ? `, by ${source.author}` : ''}):\n${source.text}`,
      maxOutputTokens: 3000,
      temperature: 0.2,
    })
    reply = result.text
  } catch (e) {
    console.error('import: model call failed', e)
    return json({ error: 'ai', message: 'The recipe reader is unavailable right now. Try again in a minute.' }, 503)
  }

  try {
    const recipe = parseModelReply(reply)
    const image = await thumbnail(source.image)
    return json({ recipe, source: { platform: source.platform, author: source.author, url: body.url }, image })
  } catch {
    return json({ error: 'no-recipe', message: "We couldn't find a recipe in that. If it's a video, paste the caption or description, which usually lists the ingredients." }, 422)
  }
}
