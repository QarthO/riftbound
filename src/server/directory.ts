import { summarize, type PlayerFeed } from '../players'
import { normalizeSearch } from '../presentation'
import { timed } from './timing'
import { readDirectory } from './store'

const norm = (s: string) =>
  normalizeSearch(s)
    .normalize('NFD')
    .replace(/[\p{M}\s#]/gu, '')
function index(feed: PlayerFeed, event: string, legend: string) {
  return summarize(
    feed.events.filter((e) => !event || e.info.id === event),
    legend,
  )
    .sort(
      (a, b) =>
        b.events - a.events ||
        b.wins - a.wins ||
        b.total - a.total ||
        a.name.localeCompare(b.name, 'en') ||
        a.id.localeCompare(b.id),
    )
    .map(({ aliases, ...row }) => ({ row, terms: aliases.map(norm) }))
}
function createIndex(feed: PlayerFeed) {
  return {
    scopes: new Map<string, ReturnType<typeof index>>(),
    events: feed.events.map(({ info: { id, name, start } }) => ({ id, name, start })),
    legends: [...new Set(feed.events.flatMap((e) => e.rows.flatMap((p) => p.legend ?? [])))],
  }
}
const indexes = new WeakMap<PlayerFeed, ReturnType<typeof createIndex>>()
export function directoryPage(feed: PlayerFeed, params: URLSearchParams) {
  const event = params.get('event') ?? '',
    legend = params.get('legend') ?? ''
  const query = (params.get('q') ?? '').trim().slice(0, 150)
  const term = norm(query)
  const offset = Math.max(0, Math.trunc(Number(params.get('offset')) || 0))
  let directory = indexes.get(feed)
  if (!directory) {
    directory = createIndex(feed)
    indexes.set(feed, directory)
  }
  const cache = directory.scopes
  const key = JSON.stringify([event, legend])
  let rows = cache.get(key)
  if (!rows) {
    rows = index(feed, event, legend)
    if (cache.size >= 8) cache.delete(cache.keys().next().value!)
    cache.set(key, rows)
  }
  const matches = term
    ? rows.filter(
        (p) =>
          p.terms.some((s) => s.includes(term)) || p.row.id === query || p.row.sourceId === query,
      )
    : rows
  const sort = params.get('sort')
  const direction = params.get('asc') === '1' ? 1 : -1
  const sorted =
    sort === 'name' || sort === 'total' || sort === 'wins' || sort === 'rate' || sort === 'events'
      ? matches
          .slice()
          .sort(
            ({ row: a }, { row: b }) =>
              direction *
              (sort === 'name'
                ? a.name.localeCompare(b.name, 'en')
                : sort === 'rate'
                  ? a.wins / (a.total || 1) - b.wins / (b.total || 1)
                  : a[sort] - b[sort]),
          )
      : matches
  const end = offset + 40
  return {
    items: sorted.slice(offset, end).map((p) => p.row),
    total: matches.length,
    next: end < sorted.length ? end : null,
    events: offset ? [] : directory.events,
    legends: offset ? [] : directory.legends,
    stale: feed.stale,
    revision: feed.revision,
  }
}
// Share a single rebuild across keystrokes. During a slow rebuild a recently
// used index may answer briefly, without extending its lifetime on fallback.
export function directoryReader(load: () => Promise<PlayerFeed>) {
  let saved: PlayerFeed | undefined
  let until = 0
  let pending: Promise<PlayerFeed> | undefined
  async function refresh() {
    const feed = await timed('players.rosters', load)
    if (!saved || feed.revision !== saved.revision || saved.stale !== feed.stale) {
      await timed('players.index', () => directoryPage(feed, new URLSearchParams()))
      saved = feed
    }
    until = Date.now() + 30000
    return saved
  }
  return async (params: URLSearchParams) => {
    const previous = saved
    if (!pending)
      pending = refresh().finally(() => {
        pending = undefined
      })
    const current = pending
    let timeout: ReturnType<typeof setTimeout> | undefined
    let refreshing = false
    try {
      const feed =
        previous && !previous.stale && Date.now() < until
          ? await Promise.race([
              current,
              new Promise<PlayerFeed>((resolve) => {
                timeout = setTimeout(() => {
                  refreshing = true
                  resolve(previous)
                }, 40)
              }),
            ])
          : await current
      const page = await timed('players.search', () => directoryPage(feed, params))
      return { ...page, refreshing }
    } finally {
      clearTimeout(timeout)
    }
  }
}
export const readPage = directoryReader(readDirectory)
