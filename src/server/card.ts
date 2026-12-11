import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { readSnapshot } from './store'
import { legendArt } from '../legends'
const cache = new Map<string, Promise<Buffer>>()
const root = existsSync('dist/client/art/banner.webp') ? 'dist/client' : 'public'
const banner = resolve(root, 'art/banner.webp')
const backdrop = () => sharp(banner).resize(1200, 480, { position: 'north' })
async function render(paths: string[]) {
  if (!paths.length) return backdrop().jpeg({ quality: 90 }).toBuffer()
  const panels = await Promise.all(
    paths.map(async (path, i) => {
      const width = paths.length === 1 ? 1200 : 600
      const source = resolve(root, '.' + path)
      const bg = await sharp(source)
        .resize(width, 480)
        .blur(25)
        .modulate({ brightness: 0.5 })
        .toBuffer()
      const art = await sharp(source)
        .resize(540, 540)
        .extract({ left: 0, top: 16, width: 540, height: 480 })
        .ensureAlpha()
        .composite([
          {
            input: Buffer.from(
              '<svg width="540" height="480"><linearGradient id="fade"><stop stop-opacity="0"/><stop offset=".21"/><stop offset=".79"/><stop offset="1" stop-opacity="0"/></linearGradient><rect width="100%" height="100%" fill="url(#fade)"/></svg>',
            ),
            blend: 'dest-in',
          },
        ])
        .png()
        .toBuffer()
      return {
        input: await sharp(bg)
          .composite([{ input: art, gravity: 'center' }])
          .png()
          .toBuffer(),
        left: i * width,
        top: 0,
      }
    }),
  )
  return backdrop().composite(panels).jpeg({ quality: 88 }).toBuffer()
}
export async function card({ searchParams }: URL) {
  const paths: string[] = []
  if (searchParams.has('player') || searchParams.has('match')) {
    const { event } = await readSnapshot()
    const m = event.matches.find((m) => m.id === searchParams.get('match'))
    for (const id of m ? [m.a, m.b] : [searchParams.get('player')]) {
      const p = event.players.find((p) => p.id === id)
      if (p?.legend) {
        const path = legendArt(p.legend)
        if (path?.startsWith('/art/')) paths.push(path)
      }
    }
  }
  const key = paths.join('|')
  if (cache.size >= 64) cache.delete(cache.keys().next().value!)
  if (!cache.has(key))
    cache.set(
      key,
      render(paths).catch(() => {
        cache.delete(key)
        return render([])
      }),
    )
  return new Response(new Uint8Array(await cache.get(key)!), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public,max-age=3600' },
  })
}
