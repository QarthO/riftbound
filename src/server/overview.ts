import { eventFilter } from './finder'
import { timed } from './timing'
import { CN, EU, NA, WORLDS, featured, official, type EventInfo } from '../events'
import {
  highlights,
  listing,
  orderEvents,
  priority,
  type Listing,
  type Overview,
} from '../overview'
import { publicSnapshots, readSnapshot, readStats, withHistory } from './store'
import { searchEvents } from './riot'

// The public finder is radius-based. Rotate through circuit host cities, reusing
// the same 100-mile searches, Redis leases and request budget as the finder.
const cities = [
  [36.17, -115.14],
  [51.507, -0.128],
  [40.713, -74.006],
  [1.352, 103.82],
  [34.052, -118.244],
  [48.776, 9.183],
  [43.653, -79.383],
  [-33.869, 151.209],
  [29.76, -95.37],
  [48.857, 2.352],
  [23.129, 113.264],
  [31.231, 121.474],
]
const areas = new Map<number, EventInfo[]>()
let cursor = 0
let nextScan = 0
const checked = new Map<string, number>()
let tracked: Listing[] = []
let pending: Promise<Overview> | undefined
let saved: Overview | undefined
let expires = 0

async function scan(now: number) {
  if (now < nextScan) return
  nextScan = now + 60000
  const from = new Date(now - 4 * 3600000).toISOString().slice(0, 10)
  const index = cursor++ % cities.length
  const [lat, lng] = cities[index]
  try {
    const page = await searchEvents(
      new URLSearchParams({ lat: String(lat), lng: String(lng), from }),
    )
    areas.set(index, page.items)
  } catch {
    /* Serve previously discovered events during outages. */
  }
  for (const [id, until] of checked) if (until <= now) checked.delete(id)
  // A scheduled start is never proof of live play. Check at most one new
  // contender per minute and let the score store handle ongoing refreshes.
  const candidate = [...areas.values()]
    .flat()
    .filter((t) => {
      const age = now - Date.parse(t.start)
      return age >= 0 && age < (priority(t) >= 10 ? 72 : 5) * 3600000 && !checked.has(t.id)
    })
    .sort((a, b) => priority(b) - priority(a) || (b.registered ?? 0) - (a.registered ?? 0))[0]
  if (candidate) {
    checked.set(candidate.id, now + 15 * 60000)
    await readSnapshot(candidate.id).catch(() => undefined)
  }
}
async function build(): Promise<Overview> {
  const now = Date.now()
  const refreshing = scan(now).catch(() => undefined)
  const [worlds, na, eu, china, feed] = await Promise.all([
    withHistory(WORLDS).catch(() => undefined),
    readSnapshot(NA).catch(() => undefined),
    readSnapshot(EU).catch(() => undefined),
    readSnapshot(CN).catch(() => undefined),
    readStats().catch(() => undefined),
  ])
  if (!areas.size)
    await Promise.race([refreshing, new Promise((resolve) => setTimeout(resolve, 600))])
  const circuit = orderEvents(
    [na, eu, china, worlds].map((snap, i) => {
      const info = snap?.event.info ?? featured[[NA, EU, CN, WORLDS][i]]
      return listing(info, now, snap)
    }),
  )
  const entries = new Map<string, Listing>()
  for (const events of areas.values())
    for (const info of events) entries.set(info.id, listing(info, now))
  for (const snap of publicSnapshots()) {
    const info = snap.event.info!
    if (
      snap.event.status === 'COMPLETED' ||
      snap.event.status === 'IN_PROGRESS' ||
      snap.event.status === 'UNSTARTED'
    )
      entries.set(info.id, listing(info, now, snap))
    else entries.delete(info.id)
  }
  for (const row of circuit) {
    for (const [id, entry] of entries) if (entry.url === row.url) entries.delete(id)
    entries.set(row.id, row)
  }
  const ordered = orderEvents([...entries.values()])
  const available = ordered.filter((t) => t.state === 'live' || t.state === 'upcoming')
  // Include the whole local day for every browser, even on a long DST
  // day, plus enough later starts for the preview and the schedule below.
  const horizon = now + 26 * 3600000
  const soon = available.filter((t) => t.state === 'live' || Date.parse(t.start) < horizon)
  const later = available.slice(soon.length, soon.length + 10)
  const major = available.filter((t) => priority(t) >= 10).slice(0, 2)
  const queue = orderEvents([...new Set([...soon, ...later, ...major])])
  const current = queue[0]
  if (current?.state === 'live' && !featured[current.id])
    void readSnapshot(current.id).catch(() => undefined)
  const results = ordered.filter((t) => t.state === 'final')
  for (const { info, field } of feed?.events ?? []) {
    if (entries.has(info.id) || results.some((t) => t.url === official(info.id))) continue
    const url = info.id.startsWith('uvs-')
      ? 'https://locator.riftbound.uvsgames.com/events/' + info.id.slice(4)
      : official(info.id)
    results.push({ ...info, url, format: 'CONSTRUCTED', registered: field, state: 'final' })
  }
  const sorted = orderEvents(results)
  const regional = sorted.filter((t) => priority(t) >= 10).slice(0, 2)
  const recent = orderEvents([...new Set([...regional, ...sorted])].slice(0, 4))
  tracked = [...ordered, ...results.filter((t) => !entries.has(t.id))]
  return {
    circuit,
    queue,
    recent,
    qualifiers: worlds?.qualifiers ?? [],
    day: Math.floor(now / 86400000),
    stats: highlights(feed ?? { events: [], revision: '', stale: true }),
  }
}
export function readOverview() {
  return timed('overview.read', loadOverview)
}
function loadOverview(): Promise<Overview> {
  if (saved && Date.now() < expires) return Promise.resolve(saved)
  if (!pending) {
    pending = timed('overview.refresh', build)
      .then((data) => {
        saved = data
        expires = Date.now() + 30000
        return data
      })
      .catch((error) => {
        if (saved) {
          expires = Date.now() + 10000
          return saved
        }
        throw error
      })
      .finally(() => {
        pending = undefined
      })
  }
  // Keep other pages responsive if an upstream championship lookup is slow.
  const fallback = saved
  if (!fallback) return pending
  return Promise.race([
    pending,
    new Promise<Overview>((resolve) => setTimeout(() => resolve(fallback), 250)),
  ])
}
export const trackedPageSize = 50
export function trackedPage(params: URLSearchParams) {
  return timed('events.search', () => findEvents(params))
}
async function findEvents(params: URLSearchParams) {
  await readOverview()
  const type = params.get('type')
  const start = Math.max(0, Number(params.get('after')) || 0)
  const rows = tracked
    .filter(eventFilter(params))
    .filter((t) => !type || t.type === type)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id))
  return {
    count: Math.ceil(rows.length / trackedPageSize),
    items: rows.slice(start, start + trackedPageSize),
    next: rows.length > start + trackedPageSize ? String(start + trackedPageSize) : null,
    stale: false,
  }
}
