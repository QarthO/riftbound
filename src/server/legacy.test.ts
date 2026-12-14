import { expect, it } from 'vitest'
import { EU, NA, featured } from '../events'
import { linkAccounts, replaces } from './legacy'
import { bestOfWinners } from '../prizes'
import { simulate } from './forecast'
import europe from './stuttgart.json'
import type { Tournament } from '../model'
import { rosterEvent, topPlayers, playerEvent } from '../players'
import { sample, unpackSample } from '../history'
import { careerFor } from '../career'
const row = (id: string, name: string) => ({
  id,
  name,
  tag: '',
  paired: true,
  wins: 1,
  losses: 0,
  draws: 0,
  legend: 'rad-149',
})
const rq = {
  ...featured[NA],
  id: 'uvs-1',
  city: 'Los Angeles',
  name: 'Regional Qualifier · Los Angeles',
  type: 'REGIONAL_QUALIFIER',
  start: '2026-09-26T17:00:00Z',
}
function qualifier(id: string, name: string, rank = 1, event = 'uvs-1') {
  return {
    info: { ...rq, id: event },
    end: '',
    players: [[id, name, null] as [string, string, null]],
    pairs: [],
    ranks: [rank],
  }
}
it('accepts only an unambiguous qualifying account and requires two qualifications for two championships', () => {
  const na = { info: featured[NA], rows: [row('a', 'Ranger')] }
  const eu = { info: featured[EU], rows: [] }
  const one = qualifier('x', 'ranger', 64)
  const two = qualifier('x', 'Ranger', 13, 'uvs-2')
  const link = (archive: (typeof one)[], attended = false, other: (typeof na)[] = []) =>
    linkAccounts(archive, attended ? { ...eu, rows: [row('x', 'Ranger')] } : eu, [
      na,
      ...other,
    ]).links.get('x')
  expect(link([one])).toBe('a')
  expect(link([one, one], true)).toBeUndefined()
  expect(link([one, two], true)).toBe('a')
  expect(link([one, qualifier('y', 'Ranger', 200)])).toBeUndefined()
  expect(link([qualifier('x', 'Ranger', 65)])).toBeUndefined()
  expect(link([one], false, [{ info: featured[EU], rows: [row('b', 'Ranger')] }])).toBeUndefined()
  expect(link([qualifier('x', 'Rangér')])).toBeUndefined()
})
it('retires the matching archive only when a native result is published', () => {
  const native = {
    info: {
      ...rq,
      id: '117111111111111111',
      type: 'REGIONAL',
      name: 'Regional Qualifier - Los Angeles',
    },
    completed: true,
    rows: [row('a', 'Ranger')],
  }
  expect(replaces(rq, native)).toBe(true)
  expect(replaces(rq, { ...native, completed: false })).toBe(false)
  expect(replaces(rq, { ...native, rows: [] })).toBe(false)
  for (const info of [
    { name: 'RQ Los Angeles side event' },
    { name: 'Regional Qualifier - Vancouver', city: 'Vancouver' },
    { start: '2027-01-01' },
  ])
    expect(replaces(rq, { ...native, info: { ...native.info, ...info } })).toBe(false)
})
it('agrees on Best-Of across the final board, profiles and both leaderboard formats', async () => {
  const event = europe as Tournament
  const winners = bestOfWinners(event)
  const forecast = await simulate(event)
  expect(winners.size).toBeGreaterThan(0)
  expect(
    new Set(
      Object.entries(forecast!.players)
        .filter(([, p]) => p.best === 1)
        .map(([id]) => id),
    ),
  ).toEqual(winners)
  for (const id of winners) {
    const player = event.players.find((p) => p.id === id)!
    expect(careerFor(id, [event])!.entries[0].bestOf).toBe(true)
    for (const roster of [rosterEvent(event)!, playerEvent(unpackSample(sample(event)))])
      expect(topPlayers([roster], player.legend!, Infinity).find((p) => p.id === id)?.bestOf).toBe(
        true,
      )
  }
  expect(bestOfWinners({ ...event, rounds: event.rounds.slice(0, 11) }).size).toBe(0)
})

it('uses the packaged archive, resolves exact UVS identities and retires an imported event everywhere', async () => {
  const { legacyIndex } = await import('./legacy')
  const eu = rosterEvent(europe as Tournament)!
  const na = { info: featured[NA], rows: [row('test-riot-id', 'BurningX')] }
  const before = legacyIndex(eu, [na])
  expect(before.entries).toHaveLength(12)
  const id = before.reverse.get('test-riot-id')!
  expect(id).toBeTruthy()
  const la = before.entries.find((e) => e.event.info.city === 'Los Angeles')!
  const appearance = la.appearance(id)!
  expect(appearance.archiveRank).toBe(28)
  expect(appearance.matches.filter((m) => m.result === 'bye')).toHaveLength(1)
  const profile = careerFor('test-riot-id', [appearance], id)!
  expect(profile.entries[0]).toMatchObject({ inferred: true, wins: 9, losses: 2, draws: 1 })
  expect(
    before.rosters
      .find((e) => e.info.id === la.event.info.id)
      ?.rows.find((p) => p.id === 'test-riot-id'),
  ).toMatchObject({ sourceId: id })
  const after = legacyIndex(eu, [
    na,
    { ...la.event, completed: true, info: { ...la.event.info, id: '117111111111111111' } },
  ])
  expect(after.entries).toHaveLength(11)
  expect(after.rosters.some((e) => e.info.id === la.event.info.id)).toBe(false)
  expect(after.entries.some((e) => e.stats?.info.id === la.event.info.id)).toBe(false)
})

it('credits published qualifier awards on the right profile and Legend, including playoff winners', async () => {
  const { legacyIndex } = await import('./legacy')
  const { entries, rosters } = legacyIndex(rosterEvent(europe as Tournament)!, [])
  const counts = []
  for (const e of entries) {
    const winners = e.event.rows.filter((p) => p.bestOf)
    counts.push(winners.length)
    expect(new Set(winners.map((p) => p.legend)).size).toBe(winners.length)
    for (const p of winners) {
      expect(p.legend).toBeTruthy()
      const profile = careerFor(p.id, [e.appearance(p.id)!])!
      expect(profile.entries[0].bestOf).toBe(true)
      expect(profile.entries[0].player.legend).toBe(p.legend)
      expect(profile.total).toBeGreaterThan(0)
    }
  }
  expect(counts).toEqual([16, 28, 28, 28, 28, 40, 40, 40, 40, 33, 33, 33])
  const houston = entries.find((e) => e.event.info.city === 'Houston')!
  expect(houston.event.rows.find((p) => p.name === 'TrinityJohn')).toMatchObject({
    bestOf: true,
    legend: 'ogn-267',
  })
  const vegas = rosters.filter((e) => e.info.id === 'uvs-365709')
  const draven = topPlayers(vegas, 'sfd-185').filter((p) => p.bestOf)
  expect(draven.map((p) => p.name)).toEqual(['ASC samdsherman'])
  expect(draven[0].bestOfEvents).toEqual(['Regional Qualifier · Las Vegas'])
  expect(topPlayers(rosters, 'sfd-185').flatMap((p) => p.bestOfEvents ?? [])).toHaveLength(11)
  expect(
    topPlayers(
      rosters.filter((e) => e.info.city === 'Los Angeles'),
      'ogs-019',
    ).some((p) => p.bestOf),
  ).toBe(false)
})

it('fails closed on mismatched cards, disqualifications and unrelated qualifiers', async () => {
  const { withQualifierAwards } = await import('./legacy')
  const winner = qualifier('eu-5939168', 'New name', 45, 'uvs-291931')
  expect(withQualifierAwards(winner).awards).toEqual(['eu-5939168'])
  expect(
    withQualifierAwards({ ...winner, players: [['eu-5939168', 'New name', 'sfd-185']] }).awards,
  ).toEqual([])
  const dq = { ...winner, disqualified: ['eu-5939168'] }
  expect(withQualifierAwards(dq).awards).toEqual([])
  const na = { info: featured[NA], rows: [row('na', 'New name')] }
  expect(linkAccounts([dq], { info: featured[EU], rows: [] }, [na]).links.size).toBe(0)
  expect(withQualifierAwards(qualifier('eu-5939168', 'New name')).awards).toEqual([])
})
