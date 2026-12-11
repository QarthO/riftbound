import { describe, expect, it } from 'vitest'
import type { Tournament, Match } from './model'
import { indexEvent, parseLocation, titleFor } from './presentation'
const pair: Match = {
  id: '117769213429413980',
  round: 1,
  table: 10,
  a: 'abc',
  b: 'def',
  scoreA: 2,
  scoreB: 0,
  games: ['a', 'a'],
  result: 'a',
}
const event: Tournament = {
  status: 'IN_PROGRESS',
  updatedAt: '2026-12-11T21:02:03Z',
  players: ['abc', 'def'].map((id) => ({
    id,
    name: id.toUpperCase(),
    legend: null,
    status: 'ACTIVE',
    tag: 'NA1',
  })),
  matches: [{ ...pair, id: 'bye-abc-r2', round: 2, b: null, table: null, result: 'bye' }, pair],
  rounds: [
    {
      number: 1,
      stage: 1,
      status: 'FINALIZED',
      duration: 60,
      startedAt: null,
      standings: [
        {
          playerId: 'abc',
          points: 3,
          rank: 1,
          wins: 1,
          losses: 0,
          draws: 0,
          gw: 1,
          omw: 0.33,
          ogw: 0.33,
        },
      ],
    },
    { number: 2, stage: 1, status: 'IN_PROGRESS', duration: 60, startedAt: null, standings: [] },
  ],
}
describe('Tournament navigation', () => {
  it('preserves 18 digit match keys, byes, and player links', () => {
    for (const m of event.matches) {
      const where = parseLocation(Object.fromEntries(new URLSearchParams('match=' + m.id)))
      expect(where.match).toBe(m.id)
      expect(titleFor(event, where)).toContain(m.b ? 'ABC vs DEF' : 'ABC vs Bye')
    }
    expect(titleFor(event, { player: 'def' })).toContain('DEF')
  })
  it('keeps published standings when a new round begins and indexes both sides in order', () => {
    const view = indexEvent(event)
    expect(view.latest?.number).toBe(2)
    expect(view.board.get('abc')?.points).toBe(3)
    expect(view.history.get('abc')?.map((m) => m.round)).toEqual([1, 2])
    expect(view.history.get('def')?.map((m) => m.round)).toEqual([1])
    expect(view.history.size).toBe(2)
  })
  it('ignores unknown tabs, off-event rounds and malformed IDs', () => {
    expect(parseLocation({ tab: 'Stats', round: '99', player: '?invalid' })).toEqual({})
  })
})
