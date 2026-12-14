import { dayKey, validZone } from '../time'
import { type EventInfo, formatLabel } from '../events'
import { level, tiers } from '../players'
import { normalizeSearch } from '../presentation'
import { searchEvents } from './riot'
import { timed } from './timing'

export function eventFilter(params: URLSearchParams) {
  const zone = validZone(params.get('tz'))
  const from = params.get('from')
  const terms = normalizeSearch((params.get('q') ?? '').slice(0, 150)).split(/\s+/)
  return (t: EventInfo) => {
    if (from && dayKey(t.start, zone) < from) return false
    if (!terms[0]) return true
    const text = normalizeSearch(
      [
        t.name,
        t.city,
        t.pool,
        t.id,
        formatLabel(t.type),
        formatLabel(t.format),
        tiers[level(t)],
      ].join(' '),
    )
    return terms.every((term) => text.includes(term))
  }
}

// The public city locator only has a geographic cursor. Search through that
// cursor in batches, sharing the original page cache for every text query.
export async function cityPage(params: URLSearchParams, signal: AbortSignal, load = searchEvents) {
  const matches = eventFilter(params)
  const cursor = new URLSearchParams(params)
  cursor.delete('q')
  cursor.delete('tz')
  // Riot accepts UTC days. Include the previous day when local midnight
  // falls before UTC midnight, then filter precise starts in the viewer's zone.
  const from = cursor.get('from')
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    const previous = Date.parse(from + 'T00:00:00Z') - 1
    if (
      Number.isFinite(previous) &&
      dayKey(new Date(previous).toISOString(), validZone(params.get('tz'))) === from
    )
      cursor.set('from', new Date(previous).toISOString().slice(0, 10))
  }
  const items: EventInfo[] = []
  let next: string | null = null,
    stale = false
  for (let i = 0; i < 2; i++) {
    signal.throwIfAborted()
    const page = await timed('events.nearby', () => load(cursor))
    items.push(...page.items.filter(matches))
    stale ||= !!page.stale
    next = page.next
    if (next === cursor.get('after')) next = null
    if (items.length || !next) break
    cursor.set('after', next)
  }
  return { items, next, stale }
}
