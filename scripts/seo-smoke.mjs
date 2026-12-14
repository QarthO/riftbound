// Exercise the production SSR bundle in-process. No network, database, or browser.
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { NA } from '../src/events.ts'
import { origin } from '../src/site.ts'

delete process.env.MYSQL_URL
delete process.env.REDIS_URL
delete process.env.RIFTLINE_UVS_BRIDGE

// The NA parser requires a full first round. Only two players advance in this fixture.
const players = Array.from({ length: 350 }, (_, i) => ({
  esportsTeamId: String(i),
  status: 'ACTIVE',
  player: {
    id: 'p' + i,
    displayName: 'Fixture ' + i,
    tagLine: 'NA',
    tournamentConfig: { deck: { legend: i % 2 ? 'rad-149' : 'ogn-247' } },
  },
}))
const swiss = (n) => ({
  roundNumber: n,
  startedAt: '2026-12-11T19:13:25Z',
  roundDuration: 60,
  status: 'FINALIZED',
  matches: Array.from({ length: n === 1 ? 175 : 1 }, (_, i) => ({
    esportsMatchId: 'r' + n + '-' + i,
    tableNumber: i + 1,
    teams: players.slice(i * 2, i * 2 + 2),
    teamOutcomes: [
      { esportsTeamId: String(2 * i), outcome: 'WIN' },
      { esportsTeamId: String(2 * i + 1), outcome: 'LOSS' },
    ],
    games: [],
  })),
  endOfRoundStandings: [0, 1].map((i) => ({
    esportsTeamId: String(i),
    rank: i + 1,
    matchPoints: 18,
    matchWins: 6,
    matchLosses: 0,
    matchDraws: 0,
    gameWinPercentage: '1',
    opponentGameWinPercentage: '0.33',
    opponentMatchWinPercentage: '0.33',
  })),
})
const tournament = {
  __typename: 'CompeteTournament',
  id: NA,
  visibility: 'UNLISTED',
  tournamentLocation: {
    city: 'Las Vegas',
    adminArea1: 'NV',
    countryCode: 'US',
    line1: 'UNLISTED_STREET_SENTINEL',
  },
  status: 'COMPLETED',
  updatedAt: '2026-12-13T20:42:00Z',
  tournamentParticipants: players,
  stages: [{ sections: [{ type: 'SWISS', rounds: [1, 6, 12].map(swiss) }] }],
}
const edges = Array.from({ length: 52 }, (_, i) => ({
  node: {
    tournament: {
      id: '12345678901234' + String(i).padStart(2, '0'),
      name: 'Nexus Night ' + i,
      startsAt: '2099-01-01T10:00:00Z',
      config: {
        format: 'CONSTRUCTED',
        playerFormat: 'ONE_V_ONE',
        participantCapacity: 16,
        tournamentType: 'NEXUS_NIGHT',
      },
      tournamentLocation: null,
      registrantCounts: [],
    },
  },
}))
globalThis.fetch = async (input) => {
  const url = new URL(input.url || String(input))
  if (url.pathname.endsWith('/' + NA)) {
    const line = '62:' + JSON.stringify([['$', { tournament }]]) + '\n'
    return new Response('<script>self.__next_f.push(' + JSON.stringify([1, line]) + ')</script>')
  }
  if (url.pathname === '/api/gql')
    return Response.json({
      data: {
        competeTournamentSearch: { edges, pageInfo: { hasNextPage: false, endCursor: null } },
        competeTournaments: [],
      },
    })
  if (url.pathname.endsWith('3333333333333333')) return new Response('No results')
  return new Response(null, { status: url.pathname.endsWith('4444444444444444') ? 404 : 503 })
}
const { default: app } = await import('../dist/server/server.js')
async function get(path, status = 200) {
  const response = await app.fetch(new Request(origin + path, { headers: { accept: 'text/html' } }))
  const html = await response.text()
  assert.equal(response.status, status, path)
  return html
}
async function page(path) {
  const doc = JSDOM.fragment((await get(path)).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ''))
  assert.equal(doc.querySelector('link[rel=canonical]')?.getAttribute('href'), origin + path, path)
  return doc
}
const home = await page('/')
for (const path of ['/players', '/stats', '/events'])
  assert(home.querySelector('a[href="' + path + '"]'))
assert((await page('/players')).querySelector('a[href="/players/page/1"]'))
const profiles = new Set()
let path = '/players/page/1'
let number = 0
while (path) {
  const doc = await page(path)
  number++
  assert.equal(path, '/players/page/' + number)
  if (number > 1)
    assert.equal(
      doc.querySelector('[rel=prev]')?.getAttribute('href'),
      '/players/page/' + (number - 1),
    )
  for (const link of doc.querySelectorAll('a.playerLine, .sheet.browseGrid a')) {
    const href = link.getAttribute('href')
    assert(!profiles.has(href), 'Repeated profile ' + href)
    profiles.add(href)
  }
  path = doc.querySelector('[rel=next]')?.getAttribute('href')
}
assert(number > 1)
await get('/players/page/' + (number + 1), 404)
await get('/players/page/01', 404)
assert((await page('/events')).querySelector('a[href="/events/page/1"]'))
assert.equal(
  (await page('/events/page/1')).querySelector('[rel=next]')?.getAttribute('href'),
  '/events/page/2',
)
assert.equal(
  (await page('/events/page/2')).querySelector('[rel=prev]')?.getAttribute('href'),
  '/events/page/1',
)
const stats = await page('/stats')
const legends = new Set(
  [...stats.querySelectorAll('a[href^="/stats?legend="]')]
    .map((a) => a.getAttribute('href'))
    .filter((href) => !href.includes('&')),
)
const xml = await get('/sitemap.xml')
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].slice(origin.length))
assert.deepEqual(profiles, new Set(urls.filter((x) => x.startsWith('/players/'))))
assert.deepEqual(legends, new Set(urls.filter((x) => x.startsWith('/stats?legend='))))
for (const [code, title] of [
  ['ogs-019', 'Wuju Bladesman'],
  ['unl-191', 'Wuju Master'],
]) {
  const doc = await page('/stats?legend=' + code)
  for (const tag of ['title', 'h1']) assert(doc.querySelector(tag).textContent.includes(title))
}
assert((await page('/worlds')).querySelector('a[href^="/players/"]'))
async function venuePage(path) {
  const html = await get(path)
  assert(!html.includes('UNLISTED_STREET_SENTINEL'))
  const doc = JSDOM.fragment(html)
  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)[
    '@graph'
  ]
  const location = graph.find((item) => item.about?.['@type'] === 'Event').about.location
  const city = doc.querySelector('.hero:not([hidden]) .info a')
  const link = doc.querySelector('footer details a')
  return { location, city, link }
}
const stuttgart = await venuePage('/events/stuttgart')
assert.equal(stuttgart.city.textContent, 'Stuttgart, Germany')
assert.equal(stuttgart.city.href, stuttgart.link.href)
assert.equal(stuttgart.link.closest('details').open, false)
assert.equal(stuttgart.link.textContent, 'Messepiazza 1, 70629 Stuttgart, Germany')
assert.equal(new URL(stuttgart.link.href).searchParams.get('q'), stuttgart.link.textContent)
assert.deepEqual(stuttgart.location, {
  '@type': 'Place',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Messepiazza 1',
    addressLocality: 'Stuttgart',
    postalCode: '70629',
    addressCountry: 'DE',
  },
  geo: { '@type': 'GeoCoordinates', latitude: 48.6936903, longitude: 9.1926685 },
})
for (const path of [
  '/events/' + NA,
  '/events/guangzhou',
  '/events/stuttgart/prizes?prizes=draft',
]) {
  const { location, link } = await venuePage(path)
  assert.equal(link, null, path)
  assert.equal(location?.address, undefined, path)
  assert.equal(location?.geo, undefined, path)
}
for (const [id, summary] of [
  [NA, '350 entries · 177 matches'],
  ['stuttgart', '314 entries · 1130 matches'],
]) {
  const root = '/events/' + id
  assert((await page(root)).querySelector('a.profileShortcut'))
  const prizes = await page(root + '/prizes')
  assert.match(prizes.textContent, /Final Swiss standings/)
  assert.doesNotMatch(prizes.textContent, /Loading prize results/)
  assert(prizes.querySelector('.raceTable tbody tr, .bestGrid section button'))
  const results = await page(root + '/legends')
  assert(results.querySelector('.eventLegendSummary').textContent.includes(summary))
  assert(results.querySelector('meta[name=description]').content.includes(summary))
}
for (const tab of ['matches', 'players', 'schedule', 'bracket', 'legends']) {
  const doc = await page('/events/guangzhou/' + tab)
  assert.equal(doc.querySelector('meta[name=robots]').content, 'noindex,follow')
}
for (const [id, status] of [
  ['3333333333333333', 404],
  ['4444444444444444', 404],
  ['5555555555555555', 503],
]) {
  await get('/events/' + id, status)
  await get('/api/scores?event=' + id, status)
}
console.log(
  `Verified ${profiles.size} player profiles across ${number} pages and ${legends.size} Legends against the local sitemap. SSR checks passed.`,
)
