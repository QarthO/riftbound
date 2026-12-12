import { expect, it } from 'vitest'
import { estimate, played, selection, winRate } from './legend-stats'
import { indexEvent } from './presentation'
import type { Match } from './model'

const A = 'rad-149',
  B = 'ogn-247',
  C = 'ven-145'
function fixture(pairs: [string, string | null, Match['result']][]) {
  return indexEvent({
    players: [A, B, C, 'rad-173', null, 'sfd-195'].map((legend, i) => ({
      legend,
      id: 'abcduz'[i],
      tag: '',
      name: String(i),
      status: 'DROPPED',
    })),
    rounds: [],
    updatedAt: '',
    status: 'IN_PROGRESS',
    matches: pairs.map(([a, b, result], i) => ({
      id: String(i),
      a,
      b,
      result,
      round: i + 1,
      scoreA: 0,
      scoreB: 0,
      games: [],
      table: i + 1,
    })),
  })
}
it('counts paired players once, merges reprints and records mirrors on both sides', () => {
  const book = fixture([
    ['a', 'b', 'a'],
    ['a', 'd', 'b'],
    ['a', null, 'bye'],
    ['c', 'u', null],
  ]).legends()
  expect(book.rows).toHaveLength(3)
  expect(book.fieldSize).toBe(5)
  expect(book.reported).toBe(2)
  const { left, right } = selection(book, A, A)
  expect(right!.code).not.toBe(A)
  expect(left.players.size).toBe(2)
  expect(left).toMatchObject({ wins: 2, losses: 1 })
  expect(left.opponents.has(A)).toBe(false)
  expect(played(left.field)).toBe(1)
  expect(winRate(book.byCode.get(C))).toBeNull()
  expect(estimate(book, A, 'rad-173')).toMatchObject({ left: 50, right: 50, mirror: true })
  expect(estimate(book, A, null)).toBeNull()
  expect(estimate(book, A, C)).toBeNull()
})
it('keeps draws and double losses in raw records and excludes them from decisive meetings', () => {
  const book = fixture([
    ['a', 'b', 'draw'],
    ['b', 'a', 'double-loss'],
    ['b', 'a', 'b'],
  ]).legends()
  const h = book.byCode.get(A)!.opponents.get(B)
  expect(h).toEqual({ wins: 1, losses: 1, draws: 1, doubleLosses: 1 })
  expect(winRate(h)).toBe(1 / 3)
  expect(estimate(book, A, B)).toMatchObject({ left: 55, right: 45, meetings: 1 })
  expect(estimate(book, B, A)).toMatchObject({ left: 45, right: 55, meetings: 1 })
})
it('falls back to field performance and never leaks this round or future results into odds', () => {
  const v = fixture([
    ['a', 'c', 'a'],
    ['b', 'c', 'b'],
    ['b', 'a', 'a'],
    ['a', 'b', 'b'],
  ])
  const m = v.event.matches[2]
  expect(v.matchOdds(m)).toMatchObject({ left: 41, right: 59, meetings: 0 })
  expect(v.matchOdds({ ...m, result: null, scoreA: 2 })).toEqual(v.matchOdds(m))
  expect(v.matchOdds({ ...m, round: 1 })).toBeNull()
  expect(v.matchOdds({ ...m, b: null })).toBeNull()
  expect(estimate(v.legends(), B, A)?.left).toBeGreaterThan(41)
})
