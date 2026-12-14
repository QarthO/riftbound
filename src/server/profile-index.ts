import { playerKey } from '../career'
import type { PlayerFeed } from '../players'

type Entry = { id: string; name: string; tag: string; start: string }
const cache = new WeakMap<PlayerFeed, Entry[]>()
const pageSize = 100
const names = new Intl.Collator('en', { sensitivity: 'base' })

// Use the same public, paired identities as the sitemap, including resolved UVS links.
export function profileIndex(feed: PlayerFeed) {
  const saved = cache.get(feed)
  if (saved) return saved
  const players = new Map<string, Entry>()
  for (const { info, rows } of feed.events) {
    for (const { id, name, tag, paired } of rows) {
      if (!paired || !playerKey(id)) continue
      const previous = players.get(id)
      if (!previous || previous.start < info.start)
        players.set(id, { id, name, tag, start: info.start })
    }
  }
  const sorted = [...players.values()].sort(
    (a, b) => names.compare(a.name, b.name) || a.id.localeCompare(b.id, 'en'),
  )
  cache.set(feed, sorted)
  return sorted
}

export function profilePage(feed: PlayerFeed, page: number) {
  const players = profileIndex(feed)
  const count = Math.ceil(players.length / pageSize)
  if (!Number.isSafeInteger(page) || page < 1 || page > count) return null
  const start = (page - 1) * pageSize
  return {
    page,
    count,
    items: players.slice(start, start + pageSize).map(({ id, name, tag }) => ({ id, name, tag })),
    ranges: Array.from({ length: count }, (_, i) => ({
      first: players[i * pageSize].name,
      last: players[Math.min((i + 1) * pageSize, players.length) - 1].name,
    })),
  }
}
