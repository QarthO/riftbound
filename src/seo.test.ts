import { expect, it } from 'vitest'
import { publicRedirect } from './paths'
import type { Tournament } from './model'
import { titleFor } from './presentation'
import { eventLegendSummary, eventPage, pageHead } from './seo'
import { sitemapPaths, sitemapXml } from './server/sitemap'
import { featured, NA } from './events'
import { origin } from './site'

it('moves old links in one permanent hop, with the full destination and no open redirect', () => {
  const old = 'https://riftbound.qdev.gg'
  const query = '?legend=sfd-185&vs=sfd-195&set=A%20B'
  for (const path of [
    '/',
    '/stats' + query,
    '/api/card?profile=42',
    '/art/banner.webp',
    '//outside.example/x',
  ]) {
    const res = publicRedirect(new URL(old + path))
    expect(res?.status).toBe(308)
    expect(res?.headers.get('cache-control')).toBe('public,max-age=3600')
    expect(res?.headers.get('location')).toBe(origin + path)
    expect(publicRedirect(new URL(origin + path))).toBeUndefined()
  }
  expect(
    publicRedirect(
      new URL(old + '/?event=' + NA + '&tab=Matches&round=11&match=123456789012345678'),
    )?.headers.get('location'),
  ).toBe(origin + '/events/' + NA + '/matches?round=11&match=123456789012345678')
  const head = publicRedirect(new URL(old + '/players/?ref=a%2Fb&ref=c'), 'HEAD')
  expect(head?.status).toBe(308)
  expect(head?.headers.get('location')).toBe(origin + '/players?ref=a%2Fb&ref=c')
  const post = publicRedirect(new URL(old + '/api/performance?event=42'), 'POST')
  expect(post?.status).toBe(308)
  expect(post?.headers.get('location')).toBe(origin + '/api/performance?event=42')
})
it('normalizes www and old public paths without redirecting the health check or API requests', () => {
  for (const [input, path] of [
    ['https://www.riftline.gg/players/?ref=a', '/players?ref=a'],
    [origin + '/?tour=worlds', '/worlds'],
    [origin + '/events/stuttgart/', '/events/stuttgart'],
    [origin + '/?tour=events', '/events'],
  ]) {
    const res = publicRedirect(new URL(input))
    expect(res?.status).toBe(308)
    expect(res?.headers.get('location')).toBe(origin + path)
    expect(publicRedirect(new URL(origin + path))).toBeUndefined()
  }
  expect(publicRedirect(new URL('http://127.0.0.1:3000/api/health'))).toBeUndefined()
  expect(publicRedirect(new URL(origin + '/api/players/'))).toBeUndefined()
})
it('consolidates round and modal links while preserving social context', () => {
  const info = featured[NA]
  expect(eventPage(info, { tab: 'Standings', player: 'p' }).path).toBe('/events/' + NA)
  const page = eventPage(info, { tab: 'Matches', round: 11, match: '123' })
  const socialPath = page.path + '?round=11&match=123'
  const head = pageHead({ ...page, title: 'Round 11', description: 'Results', socialPath })
  expect(head.links).toEqual([{ rel: 'canonical', href: origin + '/events/' + NA + '/matches' }])
  expect(head.meta).toContainEqual({ property: 'og:url', content: origin + socialPath })
  expect(head.meta.some((tag) => 'script:ld+json' in tag)).toBe(true)
  expect(eventPage(info, { tab: 'Following' }).noindex).toBe(true)
  expect(eventPage({ ...info, id: '1234567890123456', listed: false }, {}).noindex).toBe(true)
  expect(pageHead().meta).toContainEqual({ name: 'robots', content: 'noindex' })
})
it('publishes deduplicated profiles, skips unpaired entries and external events, and splits large maps', () => {
  const info = { ...featured[NA], id: 'uvs-123' }
  const row = {
    id: 'abc',
    name: 'Player',
    tag: '',
    legend: null,
    paired: true,
    wins: 1,
    losses: 0,
    draws: 0,
  }
  const feed = { revision: '1', stale: false }
  const paths = sitemapPaths(
    { ...feed, events: [{ info, rows: [row, row, { ...row, id: 'waiting', paired: false }] }] },
    { ...feed, events: [] },
  )
  expect(paths.filter((path) => path.startsWith('/players/'))).toEqual(['/players/abc'])
  expect(paths.some((path) => path.includes('uvs-') || path.includes('following'))).toBe(false)
  expect(sitemapXml(['/stats?legend=x&vs=y'], null)).toContain(
    'https://riftline.gg/stats?legend=x&amp;vs=y',
  )
  const large = Array.from({ length: 45001 }, (_, i) => '/players/' + i)
  expect(sitemapXml(large, null)).toContain('/sitemap.xml?part=2')
  expect(sitemapXml(large, '2')).toContain('/players/45000</loc>')
  expect(sitemapXml(large, '3')).toBeNull()
})

it('indexes tabs when the underlying event data arrives and keeps the preview available', () => {
  const info = featured.guangzhou
  const upcoming = {
    info,
    status: 'UNSTARTED',
    rounds: [],
    players: [],
    matches: [],
    updatedAt: '',
  }
  expect(eventPage(info, {}, upcoming).noindex).toBe(false)
  const published: Tournament = {
    ...upcoming,
    status: 'COMPLETED',
    players: ['a', 'b'].map((id, i) => ({
      id,
      name: id,
      tag: '',
      status: 'ACTIVE',
      legend: i ? 'rad-149' : 'ogn-247',
    })),
    rounds: [
      { number: 1, stage: 3, standings: [], startedAt: null, duration: 60, status: 'FINALIZED' },
    ],
    matches: [
      { id: 'm', round: 1, a: 'a', b: 'b', table: 1, games: [], scoreA: 2, scoreB: 1, result: 'a' },
    ],
  }
  for (const tab of ['Matches', 'Bracket', 'Schedule', 'Players', 'Legends'] as const) {
    expect(eventPage(info, { tab }, upcoming).noindex).toBe(true)
    expect(eventPage(info, { tab }, published).noindex).toBe(false)
  }
  expect(eventPage(info, { tab: 'Following' }, published).noindex).toBe(true)
  expect(eventLegendSummary(published)).toContain("2 entries · 1 match · Kai'Sa 100.0%")
  expect(eventLegendSummary(upcoming)).toContain('preview')
  expect(titleFor(upcoming, {})).toContain(
    'Preview | Riftbound China Regional Championship · Guangzhou, China · Jan 2–3, 2027',
  )
  expect(titleFor(published, {})).toMatch(/^Results /)
})
