import { expect, it } from 'vitest'
import { featured, NA, EU } from './events'
import { playerEvent, rosterEvent, summarize, topPlayers, type PlayerEvent } from './players'
import { unpackSample } from './history'
const row = (id: string, wins: number, losses: number) => ({
  id,
  name: 'Same',
  tag: 'NA',
  legend: 'rad-149',
  paired: true,
  wins,
  losses,
  draws: 0,
})
it('prioritizes sustained championship results, caps at five, and keeps lower-tier wins at their own level', () => {
  const events: PlayerEvent[] = [
    {
      info: featured[NA],
      rows: [
        row('rc', 6, 6),
        row('unplayed', 0, 0),
        row('short', 1, 0),
        row('best', 10, 2),
        row('another', 6, 6),
      ],
    },
    {
      info: { ...featured[EU], name: 'Regional Qualifier - Los Angeles' },
      rows: [row('rq', 8, 0), row('rc', 2, 0), { ...row('else', 10, 0), legend: 'ogn-247' }],
    },
    {
      info: { ...featured[EU], id: 'worlds', type: 'WORLD_CHAMPIONSHIP' },
      rows: [row('worlds', 10, 2)],
    },
  ]
  const players = topPlayers(events, 'rad-149')
  expect(players.map((p) => p.id)).toEqual(['worlds', 'best', 'rc', 'another', 'rq'])
  expect(players[2]).toMatchObject({ events: 2, total: 14, wins: 8, score: 9 / 22 })
  expect(topPlayers(events.slice(0, 1), 'rad-149').map((p) => p.id)).toEqual([
    'best',
    'another',
    'rc',
    'short',
  ])
})
it('joins by original IDs through sample prefixes, tracks aliases and reprints, and skips byes and pending matches', () => {
  const events = [EU, NA].map((id, i) =>
    playerEvent(
      unpackSample({
        info: featured[id],
        end: '',
        players: [
          ['a', i ? 'New' : 'Old', i ? 'rad-149' : 'rad-173'],
          ['b', 'Old', 'ogn-247'],
        ],
        pairs: [
          [1, 0, 1, i ? 'draw' : 'a', '1', 0, 0],
          [2, 0, -1, 'bye', '2', 0, 0],
          [3, 0, 1, null, '3', 0, 0],
          [4, 1, 0, 'double-loss', '4', 0, 0],
        ],
      }),
    ),
  )
  const result = topPlayers([...events, events[0]], 'rad-149')
  expect(result).toHaveLength(1)
  expect(result[0]).toMatchObject({
    id: 'a',
    name: 'New',
    aliases: ['New', 'Old'],
    events: 2,
    total: 4,
    wins: 1,
    losses: 2,
    draws: 1,
  })
  expect(summarize(events)).toHaveLength(2)
})
it('excludes hidden and team results and keeps registrations searchable without giving them a rank', () => {
  const event = {
    info: { ...featured[NA], id: '100000000000000000', listed: true },
    status: 'UNSTARTED',
    players: [{ ...row('c', 0, 0), status: 'REGISTERED' }],
    updatedAt: '',
    rounds: [],
    matches: [],
  }
  expect(rosterEvent({ ...event, info: { ...event.info, listed: false } })).toBeNull()
  expect(
    rosterEvent({ ...event, info: { ...event.info, team: true }, status: 'COMPLETED' }),
  ).toBeNull()
  const saved = rosterEvent(event)!
  expect(summarize([saved])[0]).toMatchObject({ events: 0, total: 0 })
  expect(topPlayers([saved], 'rad-149')).toEqual([])
})

it('returns lower-ranked Best-Of winners for the chosen Legend in the compact leaderboard', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    ...row(String(i + 1), 10 - i, i),
    bestOf: i === 1 || i === 7,
  }))
  const events = [
    {
      info: featured[NA],
      rows: [...rows, { ...row('other', 10, 0), legend: 'ogn-247', bestOf: true }],
    },
  ]
  const compact = topPlayers(events, 'rad-149')
  expect(compact.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5, 8])
  expect(compact.filter((p) => p.bestOf).map((p) => p.id)).toEqual(['2', '8'])
  expect(topPlayers(events, 'rad-149', Infinity)).toHaveLength(10)
})
