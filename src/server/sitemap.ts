import { featured, NA, EU, validId } from '../events'
import type { PlayerFeed } from '../players'
import type { StatsFeed } from '../stats'
import { playerKey } from '../career'
import { origin } from '../site'
import { played } from '../legend-stats'

// Read cached aggregates, never fetch individual profiles or score pages for a crawl.
export function sitemapPaths(directory: PlayerFeed, stats: StatsFeed) {
  const paths = new Set([
    '/',
    '/events',
    '/worlds',
    '/stats',
    '/players',
    '/about',
    '/privacy',
    '/terms',
  ])
  const events = new Set(Object.keys(featured))
  const profiles = new Set<string>()
  const legends = new Set<string>()
  for (const { info, rows } of directory.events) {
    if (validId(info.id)) events.add(info.id)
    for (const row of rows) if (row.paired && playerKey(row.id)) profiles.add(row.id)
  }
  for (const { info, rows } of stats.events) {
    if (validId(info.id)) events.add(info.id)
    for (const row of rows) if (played(row)) legends.add(row.code)
  }
  for (const id of events) {
    const root = '/events/' + id
    paths.add(root)
    if (id === NA || id === EU) {
      for (const tab of ['matches', 'bracket', 'schedule', 'players', 'legends', 'prizes'])
        paths.add(root + '/' + tab)
    }
  }
  for (const code of legends) paths.add('/stats?legend=' + encodeURIComponent(code))
  for (const id of [...profiles].sort()) paths.add('/players/' + id)
  return [...paths]
}

const limit = 45000
export function sitemapXml(paths: string[], part: string | null) {
  const count = Math.ceil(paths.length / limit)
  const index = part === null && count > 1
  if (part !== null && (!/^[1-9]\d*$/.test(part) || Number(part) > count)) return null
  const offset = (Number(part ?? 1) - 1) * limit
  const urls = index
    ? Array.from({ length: count }, (_, i) => '/sitemap.xml?part=' + (i + 1))
    : paths.slice(offset, offset + limit)
  const root = index ? 'sitemapindex' : 'urlset'
  const item = index ? 'sitemap' : 'url'
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<' +
    root +
    ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls
      .map(
        (path) =>
          '<' +
          item +
          '><loc>' +
          origin +
          path.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
          '</loc></' +
          item +
          '>',
      )
      .join('\n') +
    '\n</' +
    root +
    '>'
  )
}
