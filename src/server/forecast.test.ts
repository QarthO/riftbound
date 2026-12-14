import { expect, it } from 'vitest'
import type { GameResult, Tournament, Match } from '../model'
import { bestLegend, chance, payout } from '../prizes'
import { simulate } from './forecast'

function event(size = 66): Tournament {
  const players = Array.from({ length: size }, (_, i) => ({
    id: 'p' + i,
    name: 'Player ' + i,
    tag: '',
    status: 'ACTIVE',
    legend: ['rad-149', 'rad-173', 'ven-145', 'sfd-185'][i % 4],
  }))
  const standings = players.map((p, i) => ({
    playerId: p.id,
    rank: i + 1,
    points: 12,
    wins: 4,
    losses: 2,
    draws: 0,
    omw: 0.5,
    gw: 0.5,
    ogw: 0.5,
  }))
  return {
    players,
    updatedAt: '',
    status: 'IN_PROGRESS',
    matches: [],
    rounds: [
      { number: 6, status: 'FINALIZED', stage: 1, standings, startedAt: null, duration: 60 },
    ],
  }
}
function table(a: number, b: number, round: number, result: GameResult | null): Match {
  return {
    a: 'p' + a,
    b: 'p' + b,
    round,
    result,
    id: round + '-' + a,
    table: a + 1,
    scoreA: result === 'a' ? 2 : 0,
    scoreB: result === 'b' ? 2 : 0,
    games: result ? [result, result] : [],
  }
}
function advance(t: Tournament, number: number) {
  const standings = t.rounds[0].standings.map((s) => ({
    ...s,
    wins: s.wins + number - 6,
    points: s.points + 3 * (number - 6),
  }))
  t.rounds.push({ ...t.rounds[0], stage: 2, number, standings })
  return standings
}

it('separates the Top 58 draft from cash and all seven payout tiers', () => {
  expect([1, 2, 3, 4, 5, 8, 9, 16, 17, 32, 33, 58, 59, 64, 65].map(payout)).toEqual([
    10000, 5000, 2500, 2500, 1500, 1500, 1000, 1000, 500, 500, 250, 250, 250, 250, 0,
  ])
  expect(Array.from({ length: 64 }, (_, i) => payout(i + 1)).reduce((a, b) => a + b)).toBe(50000)
  expect(chance(1)).toBe('>99.9%')
  expect(chance(0)).toBe('<0.1%')
})
it('restricts Best-Of to the original eligible Legend, including alternate prints', () => {
  expect(bestLegend('RAD-173/167')).toBe('rad-149')
  expect(bestLegend('ven-145')).toBe('ven-145')
  expect(bestLegend('unl-191')).toBe('unl-191')
  for (const code of ['ogs-019', 'sfd-185', 'ogn-247', 'rad-999', null])
    expect(bestLegend(code)).toBeNull()
})
it('waits for the cut, excludes eliminated players, conserves every cut and one lead per Legend', async () => {
  const t = event()
  t.rounds[0].status = 'IN_PROGRESS'
  expect(await simulate(t, 100)).toBeUndefined()
  t.rounds[0].status = 'FINALIZED'
  t.rounds[0].standings[65].points = 11
  const result = await simulate(t, 100)
  expect(result).toEqual(await simulate(t, 100))
  expect(result?.players.p65).toBeUndefined()
  const rows = Object.values(result!.players)
  for (const [key, total] of [
    ['top8', 8],
    ['top58', 58],
    ['cash', 64],
    ['best', 2],
  ] as const) {
    expect(rows.reduce((a, c) => a + (c[key] ?? 0), 0)).toBeCloseTo(total)
  }
  for (const row of rows) {
    expect(row.top8).toBeLessThanOrEqual(row.top58)
    expect(row.top58).toBeLessThanOrEqual(row.cash)
    expect(row.minimum).toBe(0)
  }
  expect(rows[1].legendRank).toBe(2)
  expect(rows[3].best).toBeNull()
})
it('honors published pairings, partial game scores and reported results before standings publish', async () => {
  const t = event(10)
  const rows = advance(t, 11)
  for (const row of rows.slice(0, 7)) row.points += 6
  rows[9].points -= 6
  t.matches = [
    table(7, 8, 12, null),
    table(0, 9, 12, 'b'),
    table(1, 2, 12, 'a'),
    table(3, 4, 12, 'b'),
    table(5, 6, 12, 'draw'),
  ]
  const balanced = (await simulate(t, 500))!.players.p7.top8
  expect(balanced).toBeGreaterThan(0.35)
  expect(balanced).toBeLessThan(0.65)
  t.matches[0].scoreA = 1
  expect((await simulate(t, 500))!.players.p7.top8).toBeGreaterThan(balanced + 0.1)
  t.matches[0] = table(7, 8, 12, 'b')
  const f = (await simulate(t, 25))!
  expect(f.live).toBe(12)
  expect(f.players.p7).toMatchObject({ top8: 0, minimum: 1000 })
  expect(f.players.p8).toMatchObject({ top8: 1, minimum: 1500 })
})
it('uses final Swiss ranks and raises the cash floor for verified playoff wins', async () => {
  const t = event()
  advance(t, 12)
  t.matches = [table(0, 7, 13, 'a'), table(0, 3, 14, 'a'), table(1, 0, 15, 'b')]
  const f = (await simulate(t))!
  expect(f.trials).toBe(0)
  expect(f.players.p0).toMatchObject({ minimum: 10000, best: 1 })
  expect(f.players.p1).toMatchObject({ minimum: 5000, best: 0 })
  expect(f.players.p3.minimum).toBe(2500)
  expect(f.players.p7.minimum).toBe(1500)
  expect(f.players.p57).toMatchObject({ top58: 1, minimum: 250 })
  expect(f.players.p58).toMatchObject({ top58: 0, minimum: 250 })
  expect(f.players.p64).toMatchObject({ cash: 0, minimum: 0 })
})

it('excludes explicit disqualifications from prize projections and the final awards', async () => {
  const t = event()
  const { featured, NA } = await import('../events')
  const { bestOfWinners } = await import('../prizes')
  t.info = featured[NA]
  t.players[0].status = 'DISQUALIFIED'
  advance(t, 12)
  const stats = await simulate(t)
  expect(stats?.players.p0).toBeUndefined()
  expect(stats?.players.p1.best).toBe(1)
  expect(bestOfWinners(t)).toEqual(new Set(['p1', 'p2']))
})
