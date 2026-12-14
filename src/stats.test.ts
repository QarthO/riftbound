import { it, expect } from 'vitest'
import { EU, NA, featured } from './events'
import { type Sample } from './history'
import { eventStats, historyStats, statsSearch, statsUrl, statsCard } from './stats'
import { played, rateLabel } from './legend-stats'

function event(id: string, outcomes: Sample['pairs'][number][3][]): Sample {
  return {
    info: featured[id],
    end: featured[id].start,
    players: [
      ['a', 'A', 'rad-173'],
      ['b', 'B', 'ogn-247'],
      ['c', 'C', 'rad-149'],
    ],
    pairs: outcomes.map((result, i) => [
      i + 1,
      0,
      result === 'bye' ? -1 : 1,
      result,
      'match-' + i,
      0,
      0,
    ]),
  }
}
it('weights historical rates by matches and tracks independent event entries', () => {
  const one = event(EU, ['a', 'bye', null])
  const two = event(NA, ['b', 'b', 'draw'])
  const view = historyStats(
    [eventStats(two)!, eventStats(one)!],
    statsSearch({ legend: 'RAD-173', vs: 'ogn-247' }),
  )
  expect(view.history.map((h) => h.event.info.id)).toEqual([EU, NA])
  expect(view.code).toBe('rad-149')
  expect(view.legend?.entries).toBe(2)
  expect(view.field).toBe(4)
  expect(view.matches).toBe(4)
  expect(rateLabel(view.result)).toBe('25.0%')
  expect(view.result).toMatchObject({ wins: 1, losses: 2, draws: 1 })
  expect(JSON.stringify(view.events)).not.toContain('match-')
})
it('counts mirrors for both entries and excludes unlisted, team, missing and non-Constructed results', () => {
  const s = event(NA, ['a', 'double-loss'])
  s.pairs.push([3, 0, 2, 'a', 'mirror', 2, 0])
  const row = eventStats(s)!.rows.find((r) => r.code === 'rad-149')!
  expect(played(row)).toBe(4)
  expect(row.entries).toBe(2)
  expect(row.opponents).toHaveLength(1)
  expect(row.doubleLosses).toBe(1)
  for (const override of [
    { listed: false },
    { listed: true, team: true },
    { listed: true, format: 'SEALED' },
  ])
    expect(
      eventStats({ ...s, info: { ...s.info, id: '117152386808047039', ...override } }),
    ).toBeNull()
  expect(eventStats(event(EU, ['bye', null]))).toBeNull()
})
it('filters by inclusive UTC start dates, type and card pool and never substitutes a missing Legend', () => {
  const eu = eventStats(event(EU, ['a']))!,
    na = eventStats(event(NA, ['b']))!
  const events = [eu, { ...na, info: { ...na.info, pool: 'Legacy', type: 'NEXUS_NIGHT' } }]
  const where = statsSearch({
    type: 'REGIONAL',
    set: 'Radiance',
    from: '2026-11-06',
    to: '2026-11-06',
    legend: 'rad-149',
  })
  expect(historyStats(events, where).events).toEqual([eu])
  expect(historyStats(events, { set: 'Legacy' }).events).toHaveLength(1)
  expect(historyStats(events, { type: 'NEXUS_NIGHT' }).events[0].info.id).toBe(NA)
  expect(historyStats(events, { legend: 'ven-145' }).result).toBeUndefined()
  expect(
    statsSearch({ from: '2026-02-30', type: '?bad', legend: 'rad-173', vs: 'rad-149' }),
  ).toMatchObject({ from: undefined, type: undefined, legend: 'rad-149', vs: undefined })
  expect(
    statsSearch(Object.fromEntries(new URL(statsUrl(where), 'https://example.com').searchParams)),
  ).toEqual(where)
  expect(statsCard({ events, stale: false, revision: 'v1' }, where)).toMatchObject({
    name: 'Riven',
    matches: 1,
    rate: '100.0%',
  })
})
