import { test, expect } from 'vitest'
import { careerFor } from './career'
import { featured, NA } from './events'
import { pathFor, readPath } from './paths'
import { type LocationState, parseLocation } from './presentation'
import type { Tournament } from './model'
const event: Tournament = {
  info: featured[NA],
  updatedAt: featured[NA].start,
  status: 'COMPLETED',
  rounds: [],
  players: ['aa', 'bb'].map((id) => ({
    id,
    name: 'Same Name',
    legend: 'rad-149',
    status: 'ACTIVE',
    tag: 'NA',
  })),
  matches: [
    { id: '1', round: 1, table: 1, games: [], a: 'aa', b: 'bb', scoreA: 2, scoreB: 1, result: 'a' },
    {
      id: '2',
      round: 2,
      table: 1,
      games: [],
      a: 'aa',
      b: null,
      scoreA: 2,
      scoreB: 0,
      result: 'bye',
    },
  ],
}
test('career combines public appearances across sets without double counting byes, duplicate events or matching display names', () => {
  const other = {
    ...event,
    info: {
      ...featured[NA],
      id: '117164133139145585',
      pool: 'Legacy',
      listed: true,
      format: 'SEALED',
    },
    players: event.players.map((p) => ({ ...p, legend: null })),
    matches: [{ ...event.matches[0], a: 'bb', b: 'aa' }],
  }
  const result = careerFor('aa', [
    event,
    other,
    event,
    { ...other, info: { ...other.info, id: '117164133139145586', listed: false } },
  ])!
  expect(result).toMatchObject({ total: 2, wins: 1, losses: 1, rate: '50.0%', events: 2 })
  expect(result.byLegend[0].total).toBe(1)
  expect(result.entries[0].matches[1].outcome).toBe('Bye')
  expect(careerFor('unknown', [event])).toBeNull()
})
test('round trips public URLs, tabs, numeric IDs, scopes and context', () => {
  for (const [state, expected] of [
    [{ tour: 'events' }, '/events'],
    [{ tour: 'worlds' }, '/worlds'],
    [{ event: NA, tab: 'Legends', scope: 'event' }, '/events/' + NA + '/legends?scope=event'],
    [{ event: 'stuttgart', player: 'eu-12' }, '/events/stuttgart?player=eu-12'],
    [
      { event: NA, tab: 'Matches', round: 12, match: NA },
      '/events/' + NA + '/matches?round=12&match=' + NA,
    ],
  ] as [LocationState, string][]) {
    expect(pathFor(state)).toBe(expected)
    expect(
      parseLocation(
        Object.fromEntries(readPath(new URL(expected, 'https://example.com')).searchParams),
      ),
    ).toMatchObject(state)
  }
})
test('moves legacy standings prize links to the dedicated prizes tab', () => {
  expect(pathFor({ event: NA, tab: 'Standings', prizes: 'best', legend: 'rad-149' })).toBe(
    '/events/' + NA + '/prizes?prizes=best&legend=rad-149',
  )
  const url = readPath(new URL('https://example.org/events/' + NA + '/prizes'))
  expect(parseLocation(Object.fromEntries(url.searchParams)).tab).toBe('Prizes')
})

test('a DQ replaces the event placement, preserves matches and does not label a drop', () => {
  const t = {
    ...event,
    archiveRank: 10,
    players: event.players.map((p) => ({
      ...p,
      status: p.id === 'aa' ? 'DISQUALIFIED' : 'DROPPED',
    })),
  }
  expect(careerFor('aa', [t])!.entries[0]).toMatchObject({
    placement: 'DQ',
    rank: undefined,
    total: 1,
    bestOf: false,
  })
  expect(careerFor('bb', [t])!.entries[0].placement).toBe('#10')
})
