import { createHash } from 'node:crypto'
import { loadImage } from '@napi-rs/canvas'
import { preview, revision } from './preview'
import { card, renderCard } from './server/card'
import { describe, expect, it } from 'vitest'
import type { Tournament, Match } from './model'
import { indexEvent, parseLocation, titleFor, pages, type LocationState } from './presentation'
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

describe('Share previews', () => {
  const snapshot = { event, checkedAt: event.updatedAt, stale: false }
  it('uses the latest published standing and shows results from the player’s side', () => {
    expect(preview(snapshot, { player: 'abc' })).toMatchObject({
      rank: '#1',
      record: '1–0–0',
      points: 3,
      after: 1,
      sub: expect.stringContaining('Bye'),
    })
    expect(preview(snapshot, { player: 'def' })).toMatchObject({
      rank: '—',
      sub: expect.stringContaining('Lost 0–2 vs ABC'),
    })
  })
  it('separates byes, live pairings and results and honors selected rounds', () => {
    expect(preview(snapshot, { match: pair.id })).toMatchObject({
      state: 'Final',
      result: '2–0',
      winner: 'a',
    })
    expect(preview(snapshot, { match: 'bye-abc-r2' })).toMatchObject({ state: 'Bye', b: null })
    expect(preview(snapshot, { round: 1 })).toMatchObject({
      stats: { reported: 1, total: 1, byes: 0 },
    })
    expect(titleFor(event, {})).toMatch(/^Standings /)
    expect(preview(snapshot, {})).toEqual(preview(snapshot, { tab: 'Standings' }))
    expect(preview(snapshot, { tab: 'Matches' })).toMatchObject({
      stats: { reported: 0, total: 0, byes: 1 },
    })
    expect(preview(snapshot, { tab: 'Standings' })).toMatchObject({ after: 'After round 1' })
    expect(preview(snapshot, { tab: 'Bracket' })).toMatchObject({ published: false })
  })
  it('shares the highest legend win rates while preserving explicit matchup order', () => {
    const players = ['rad-149', 'ven-145', 'ven-145', 'sfd-195', 'ogn-247'].map((legend, i) => ({
      ...event.players[0],
      id: String(i),
      legend,
    }))
    const matches = [
      ['0', '1'],
      ['0', '3'],
      ['3', '2'],
      ['4', '1'],
    ].map(([a, b], i): Match => ({
      ...pair,
      id: String(i),
      a,
      b,
      result: i === 3 ? null : 'a',
    }))
    const data = { ...snapshot, event: { ...event, players, matches } }
    expect(preview(data, { tab: 'Legends' })).toMatchObject({
      heading: 'Highest win rates',
      rows: [
        { code: 'rad-149', rate: '100.0%' },
        { code: 'sfd-195', rate: '50.0%' },
        { code: 'ven-145', rate: '0.0%' },
      ],
      description: expect.stringMatching(/^Riven · 1 player · 100.0% WR/),
    })
    expect(preview(data, { tab: 'Legends', legend: 'ven-145', vs: 'rad-149' })).toMatchObject({
      heading: 'Nasus vs Riven',
      rows: [{ code: 'ven-145' }, { code: 'rad-149' }],
    })
  })
  it('versions shared links when scores change or the upstream feed goes stale', () => {
    const key = revision(snapshot)
    expect(revision({ ...snapshot, checkedAt: '2026-12-11T21:03:03Z' })).toBe(key)
    expect(revision({ ...snapshot, stale: true })).not.toBe(key)
    expect(
      revision({ ...snapshot, event: { ...event, updatedAt: '2026-12-11T21:03:03Z' } }),
    ).not.toBe(key)
  })
  it('shares the EU draft independently of live NA standings and downloads a full PNG', async () => {
    const where = parseLocation({ prizes: 'draft' })
    expect(titleFor(event, where)).toContain('European')
    expect(preview({ ...snapshot, stale: true }, where)).toMatchObject({
      kind: 'draft',
      stale: false,
    })
    const response = await card(
      new URL('https://riftbound.qdev.gg/api/card?prizes=draft&download=png'),
    )
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(await loadImage(Buffer.from(await response.arrayBuffer()))).toMatchObject({
      width: 1800,
      height: 1500,
    })
  })
  it('renders a distinct wide JPEG for every tab, player and match even with shared art', async () => {
    const views: LocationState[] = [
      ...pages.map((tab) => ({ tab })),
      { prizes: 'draft' },
      { player: 'abc' },
      { player: 'def' },
      { match: pair.id },
      { match: 'bye-abc-r2' },
    ]
    const hashes = new Set()
    for (const view of views) {
      const buffer = await renderCard(preview(snapshot, view))
      const { width, height } = await loadImage(buffer)
      expect([width, height]).toEqual([1200, 480])
      hashes.add(createHash('sha256').update(buffer).digest('hex'))
    }
    expect(hashes.size).toBe(views.length)
  })
})
