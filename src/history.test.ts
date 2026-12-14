import { expect, it } from 'vitest'
import { featured, NA, EU, CN, WORLDS } from './events'
import { sample } from './history'
import { indexEvent, parseLocation } from './presentation'
import type { Tournament } from './model'
import europe from './server/stuttgart.json'

function event(id: string): Tournament {
  return {
    info: featured[id],
    updatedAt: featured[id].start,
    status: 'COMPLETED',
    rounds: [],
    players: ['alpha', 'beta'].map((legend, i) => ({
      id: String(i),
      name: 'Same alias',
      legend,
      status: 'ACTIVE',
      tag: '',
    })),
    matches: [
      { id: '1', round: 1, a: '0', b: '1', scoreA: 2, scoreB: 0, result: 'a', games: [], table: 1 },
    ],
  }
}
it('namespaces entries and excludes current, later and overlapping results from pre-match predictions', () => {
  const early = event(EU)
  const current = event(NA)
  const later = event(CN)
  const v = indexEvent(current, [sample(early), sample(later), sample(event(WORLDS))])
  expect(v.legends().fieldSize).toBe(6)
  expect(v.legends().byCode.get('alpha')?.opponents.get('beta')?.wins).toBe(3)
  expect(v.legends(1).reported).toBe(1)
  expect(v.legends(2).reported).toBe(2)
  early.updatedAt = current.updatedAt
  expect(indexEvent(current, [sample(early)]).legends(1).reported).toBe(0)
})
it('keeps the chosen scope and rejects teams, unknown pools and other formats', () => {
  const current = event(NA)
  const early = sample(event(EU))
  const samples = [early, sample(event(CN))]
  expect(indexEvent(current, samples, 'event').legends().reported).toBe(1)
  expect(indexEvent(current, samples, EU + ',' + CN).legends().fieldSize).toBe(4)
  for (const variant of [{ format: 'SEALED' }, { team: true }, { pool: 'Unknown' }]) {
    const s = { ...early, info: { ...early.info, ...variant } }
    expect(indexEvent(current, [s]).legends().reported).toBe(1)
  }
  expect(parseLocation({ event: NA, scope: EU + ',' + NA })).toMatchObject({
    event: NA,
    scope: EU + ',' + NA,
  })
  expect(parseLocation({ event: 'bad', scope: 'abc' })).toMatchObject({
    event: undefined,
    scope: undefined,
  })
})
it('previews the Radiance field from published results without seeding the Legacy event', () => {
  const real = europe as Tournament
  const preview = (id: string) =>
    indexEvent({ ...event(id), status: 'UNSTARTED', matches: [], players: [] }, [sample(real)])
  expect(preview(CN).legends().reported).toBeGreaterThan(1000)
  expect(preview(WORLDS).legends().reported).toBe(0)
  expect(new Set(real.matches.filter((m) => m.round === 13).flatMap((m) => [m.a, m.b])).size).toBe(
    8,
  )
})
