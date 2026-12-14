import { expect, it } from 'vitest'
import { featured, NA, EU, CN, WORLDS } from './events'
import { listing, orderEvents, highlights, champion } from './overview'
import type { Snapshot, Tournament } from './model'
const now = Date.parse('2026-12-14T18:00Z')
const active: Snapshot = {
  stale: false,
  checkedAt: new Date(now).toISOString(),
  event: {
    status: 'IN_PROGRESS',
    updatedAt: new Date(now).toISOString(),
    players: [],
    matches: [],
    rounds: [],
  },
}
const local = {
  ...featured[NA],
  id: '1234567891234567',
  type: 'NEXUS_NIGHT',
  name: 'Nexus night',
  registered: 100,
}
const rq = {
  ...local,
  id: '1234567891234568',
  type: 'REGIONAL',
  name: 'Regional Qualifier',
  registered: 16,
}
it('chooses live by tier ahead of any upcoming tournament, then breaks simultaneous starts by tier', () => {
  const rows = [
    listing(local, now, active),
    listing(featured[WORLDS], now),
    listing(rq, now, active),
    listing(featured[NA], now, active),
  ]
  expect(orderEvents(rows).map((t) => t.id)).toEqual([NA, rq.id, local.id, WORLDS])
  const later = [featured[WORLDS], featured[CN], local, rq].map((t) => listing(t, 0))
  expect(orderEvents(later).map((t) => t.id)).toEqual([rq.id, local.id, CN, WORLDS])
})
it('keeps overdue or stale listings out of live and orders results newest first', () => {
  expect(listing(local, now).state).toBe('scheduled')
  expect(listing(local, now, { ...active, stale: true }).state).toBe('scheduled')
  const final = { ...active, event: { ...active.event, status: 'COMPLETED' } }
  expect(
    orderEvents([
      listing(featured[EU], now, final),
      listing(featured[NA], now, final),
      listing(featured[CN], now),
    ]).map((t) => t.id),
  ).toEqual([CN, NA, EU])
})
it('publishes a winner only for a completed, unambiguous final with the winning score first', () => {
  const e: Tournament = {
    ...active.event,
    status: 'COMPLETED',
    players: [{ id: 'b', tag: '', name: 'Winner', legend: null, status: 'ACTIVE' }],
    rounds: [
      { stage: 3, number: 6, status: 'FINALIZED', duration: 60, standings: [], startedAt: null },
    ],
    matches: [
      {
        id: 'final',
        round: 6,
        table: 1,
        a: 'a',
        b: 'b',
        scoreA: 1,
        scoreB: 2,
        result: 'b',
        games: [],
      },
    ],
  }
  expect(champion(e)).toMatchObject({ name: 'Winner', score: '2–1' })
  expect(champion({ ...e, status: 'IN_PROGRESS' })).toBeUndefined()
  expect(champion({ ...e, matches: [...e.matches, ...e.matches] })).toBeUndefined()
})
it('picks the strongest qualifying non-mirror matchup from published stats', () => {
  const counts = { wins: 40, losses: 20, draws: 0, doubleLosses: 0 }
  const data = highlights({
    events: [
      {
        info: featured[NA],
        field: 20,
        matches: 123,
        rows: [
          {
            ...counts,
            wins: 90,
            code: 'rad-149',
            entries: 6,
            opponents: [
              ['rad-149', { ...counts, wins: 60 }],
              ['ven-143', { ...counts, losses: 0 }],
              ['ven-155', counts],
            ],
          },
        ],
      },
    ],
    revision: 'test',
    stale: false,
  })
  expect(data.facts.map((f) => f.vs)).toEqual([undefined, 'ven-155'])
  expect(data.matches).toBe(123)
})
