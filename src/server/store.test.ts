import { afterEach, expect, test, vi } from 'vitest'
import {
  indexChanges,
  parseEvent,
  readSnapshot,
  refreshSnapshot,
  publicEvent,
  isChampionship,
} from './store'

const players = Array.from({ length: 365 }, (_, i) => ({
  esportsTeamId: String(i),
  status: 'ACTIVE',
  player: {
    id: 'p' + i,
    displayName: 'Player ' + i,
    tagLine: 'NA',
    tournamentConfig: { deck: { legend: 'rad-149' } },
  },
}))
const pairs = Array.from({ length: 182 }, (_, i) => ({
  esportsMatchId: 'match' + i,
  tableNumber: i + 1,
  teams: players.slice(2 * i, 2 * i + 2),
  teamOutcomes: null,
  games: [],
}))
const win = [
  { esportsTeamId: '1', outcome: 'LOSS' },
  { esportsTeamId: '0', outcome: 'WIN' },
]
const draw = win.map((t) => ({ ...t, outcome: 'TIE' }))
const swiss = {
  roundNumber: 1,
  startedAt: '2026-12-11T19:13:25Z',
  roundDuration: 60,
  status: 'FINALIZED',
  matches: [
    {
      ...pairs[0],
      status: 'IN_PROGRESS',
      teamOutcomes: win,
      games: [
        { number: 2, teamOutcomes: draw },
        { number: 1, teamOutcomes: win },
        { number: 3, teamOutcomes: win },
      ],
    },
    ...pairs.slice(1),
    {
      esportsMatchId: 'bye-364',
      teams: [players[364], { esportsTeamId: 'bye-opponent-364' }],
      teamOutcomes: null,
      games: [{ number: 1, teamOutcomes: ['$62:ref:0', '$62:ref:1'] }],
    },
  ],
  endOfRoundStandings: [
    {
      esportsTeamId: '0',
      rank: 1,
      matchPoints: 3,
      matchWins: 1,
      matchLosses: 0,
      matchDraws: 0,
      gameWinPercentage: '1',
      opponentGameWinPercentage: '0.33',
      opponentMatchWinPercentage: '0.33',
    },
  ],
}
const fixture = {
  __typename: 'CompeteTournament',
  id: '117670866933751199',
  status: 'IN_PROGRESS',
  updatedAt: '2026-12-11T20:42:00.175734Z',
  tournamentParticipants: players,
  stages: [
    {
      sections: [
        {
          type: 'SWISS',
          rounds: [
            swiss,
            {
              ...swiss,
              roundNumber: 7,
              status: 'IN_PROGRESS',
              matches: [{ ...pairs[1], esportsMatchId: 'day2' }],
            },
          ],
        },
        {
          type: 'SINGLE_ELIM',
          rounds: [
            {
              ...swiss,
              roundNumber: 1,
              startedAt: null,
              roundDuration: null,
              matches: [
                { ...pairs[0], esportsMatchId: 'quarterfinal', structuralId: 'r1_m1' },
                { ...pairs[1], teams: [] },
              ],
            },
          ],
        },
      ],
    },
  ],
}
function page(data: unknown = fixture) {
  const line = '62:' + JSON.stringify([['$', { tournament: data }]]) + '\n'
  return [line.slice(0, 89), line.slice(89)]
    .map((chunk) => '<script>self.__next_f.push(' + JSON.stringify([1, chunk]) + ')</script>')
    .join('')
}

test('resolves team IDs, game order, byes, day two and the knockout bracket', () => {
  const event = parseEvent(page())
  expect(event.rounds.map((r) => [r.number, r.stage])).toEqual([
    [1, 1],
    [7, 2],
    [13, 3],
  ])
  expect(event.matches[0]).toMatchObject({
    a: 'p0',
    b: 'p1',
    games: ['a', 'draw', 'a'],
    scoreA: 2,
    scoreB: 0,
    result: 'a',
  })
  expect(event.matches[182]).toMatchObject({ a: 'p364', b: null, result: 'bye', table: null })
  expect(event.rounds[0]?.standings[0]).toMatchObject({ playerId: 'p0', omw: 0.33, points: 3 })
  expect(event.matches.at(-1)).toMatchObject({ slot: 'r1_m1', round: 13, result: null })
  expect(event.matches).toHaveLength(185)
})
test('keeps later rounds when both players receive match and game losses', () => {
  const losses = win.map((t) => ({ ...t, outcome: 'LOSS' }))
  const fourth = {
    ...swiss,
    roundNumber: 4,
    matches: [
      {
        ...pairs[0],
        esportsMatchId: 'both-lost',
        tableNumber: 162,
        teamOutcomes: losses,
        games: [1, 2, 3].map((number) => ({ number, teamOutcomes: losses })),
      },
    ],
  }
  const fifth = {
    ...swiss,
    roundNumber: 5,
    matches: [{ ...pairs[0], esportsMatchId: 'after', teamOutcomes: win }],
  }
  const event = parseEvent(
    page({
      ...fixture,
      stages: [{ sections: [{ type: 'SWISS', rounds: [swiss, fourth, fifth] }] }],
    }),
  )
  expect(event.matches.at(-2)).toMatchObject({
    table: 162,
    scoreA: 0,
    scoreB: 0,
    result: 'double-loss',
    games: ['double-loss', 'double-loss', 'double-loss'],
  })
  expect(event.matches.at(-1)).toMatchObject({ round: 5, result: 'a' })
})

test('rejects contradictory wins with the affected round and table', () => {
  const conflict = { ...pairs[0], teamOutcomes: win.map((t) => ({ ...t, outcome: 'WIN' })) }
  const round = { ...swiss, matches: [conflict, ...pairs.slice(1)] }
  expect(() =>
    parseEvent(page({ ...fixture, stages: [{ sections: [{ type: 'SWISS', rounds: [round] }] }] })),
  ).toThrow('Inconsistent outcomes at round 1, table 1: WIN/WIN')
})

test('rejects an interstitial, another event, or a partial roster', () => {
  expect(() => parseEvent('maintenance')).toThrow()
  expect(() => parseEvent(page({ ...fixture, id: 'other' }))).toThrow()
  expect(() => parseEvent(page({ ...fixture, tournamentParticipants: [] }))).toThrow()
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
test('coalesces concurrent reads, keeps the saved result through failure and respects Retry-After', async () => {
  vi.stubEnv('MYSQL_URL', '')
  vi.stubEnv('REDIS_URL', '')
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
  const get = vi
    .fn()
    .mockResolvedValueOnce(new Response(page()))
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '600' } }))
    .mockResolvedValueOnce(new Response(page({ ...fixture, updatedAt: '2026-12-11T20:43:00Z' })))
    .mockResolvedValueOnce(new Response(page(fixture)))
    .mockResolvedValueOnce(
      new Response(page({ ...fixture, status: 'COMPLETED', updatedAt: '2026-12-11T20:44:00Z' })),
    )
  vi.stubGlobal('fetch', get)
  const [first] = await Promise.all([readSnapshot(), readSnapshot(), refreshSnapshot()])
  expect(first.stale).toBe(false)
  await refreshSnapshot()
  expect(get).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)
  const fallback = await refreshSnapshot()
  expect(fallback.stale).toBe(true)
  expect(fallback.event).toBe(first.event)
  await vi.advanceTimersByTimeAsync(599_999)
  await refreshSnapshot()
  expect(get).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1)
  const fresh = await refreshSnapshot()
  expect(fresh.stale).toBe(false)
  expect(fresh.event.updatedAt).toBe('2026-12-11T20:43:00Z')
  expect(get).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(60_000)
  const regressed = await refreshSnapshot()
  expect(regressed.event).toBe(fresh.event)
  expect(regressed.stale).toBe(true)
  await vi.advanceTimersByTimeAsync(60_000)
  expect((await refreshSnapshot()).event.status).toBe('COMPLETED')
  await vi.advanceTimersByTimeAsync(59 * 60_000)
  expect(get).toHaveBeenCalledTimes(5)
})

const local = {
  ...fixture,
  id: '117152386808047039',
  startsAt: '2027-01-01T23:30:00Z',
  name: 'Local event',
  config: {
    __typename: 'RiftboundTournamentConfig',
    playerFormat: 'ONE_V_ONE',
    format: 'CONSTRUCTED',
    tournamentType: 'REGIONAL',
    participantCapacity: 32,
    roundCount: 3,
    secondSwissStage: null,
    finalBracketStage: { participantCount: 4 },
  },
  tournamentLocation: { city: 'Guangzhou', adminArea1: null, countryCode: 'CN' },
}
// Public PlayRiftbound event 117514076295982946, including its separate suite number.
const location = {
  line1: '5300 South Eastern Avenue',
  line2: 'Suite 140',
  city: 'Las Vegas',
  adminArea1: 'NV',
  postalCode: '89119',
  countryCode: 'US',
  formattedAddress: '5300 S Eastern Ave Ste 140, Las Vegas, NV 89119, USA',
  latitude: 36.0925544,
  longitude: -115.1182025,
}
test('uses the same listed venue on the score page and roster response', () => {
  const t = { ...local, visibility: 'LISTED', tournamentLocation: location }
  const parsed = parseEvent(page(t), t.id)
  expect(parsed.venue).toEqual({
    label: location.formattedAddress,
    address: {
      streetAddress: '5300 South Eastern Avenue, Suite 140',
      addressLocality: 'Las Vegas',
      addressRegion: 'NV',
      postalCode: '89119',
      addressCountry: 'US',
    },
    geo: { latitude: location.latitude, longitude: location.longitude },
  })
  expect(publicEvent({ data: { competeTournaments: [t] } }, t.id).venue).toEqual(parsed.venue)
})
test('discards venue details before saving unlisted, private and unknown-visibility events', () => {
  for (const visibility of ['UNLISTED', 'PRIVATE', undefined]) {
    for (const source of [local, fixture]) {
      const t = { ...source, visibility, tournamentLocation: location }
      const event = parseEvent(page(t), t.id)
      expect(event.venue).toBeUndefined()
      expect(JSON.stringify(event)).not.toContain('Eastern')
    }
  }
})
test('keeps scores and city data when street details are missing or unusable', () => {
  const read = (tournamentLocation: unknown) =>
    parseEvent(page({ ...local, visibility: 'LISTED', tournamentLocation }), local.id)
  expect(read(null).venue).toBeUndefined()
  for (const line1 of [undefined, null, ' ', 123]) {
    const event = read({ ...location, line1 })
    expect(event.venue).toBeUndefined()
    expect(event.info?.city).toBe('Las Vegas, NV, US')
  }
  const venue = read({
    ...location,
    formattedAddress: null,
    line2: null,
    postalCode: null,
    latitude: 91,
  }).venue
  expect(venue?.label).toBe('5300 South Eastern Avenue, Las Vegas, NV, US')
  expect(venue?.geo).toBeUndefined()
  expect(venue?.address.postalCode).toBeUndefined()
})
test('unstarted events show only confirmed registrations, without exposing decks', () => {
  const t = {
    ...local,
    status: 'UNSTARTED',
    tournamentParticipants: [],
    stages: [],
    tournamentRegistrants: [
      { status: 'REGISTERED', player: players[0].player },
      { status: 'WAITLIST', player: players[1].player },
    ],
  }
  const e = publicEvent({ data: { competeTournaments: [t] } }, local.id)
  expect(e.players).toHaveLength(1)
  expect(e.players[0].legend).toBeNull()
  expect(e.matches).toEqual([])
  expect(isChampionship('guangzhou', e.info!)).toBe(true)
  expect(isChampionship('guangzhou', { ...e.info!, type: 'NEXUS_NIGHT' })).toBe(false)
  expect(isChampionship('guangzhou', { ...e.info!, city: 'Shenzhen' })).toBe(false)
})
test('local playoff offsets follow the published Swiss rounds', () => {
  const t = {
    ...local,
    stages: [
      {
        sections: [
          { type: 'SWISS', rounds: [{ ...swiss, roundNumber: 3 }] },
          {
            type: 'SINGLE_ELIM',
            rounds: [{ ...swiss, matches: [{ ...pairs[0], esportsMatchId: 'semi' }] }],
          },
        ],
      },
    ],
  }
  const e = publicEvent({ data: { competeTournaments: [t] } }, local.id)
  expect(e.rounds.map((r) => r.number)).toEqual([3, 4])
  expect(e.info?.cut).toBe(4)
})

test('skips index rebuilds for an unchanged poll, detects live results and final corrections', () => {
  const event = parseEvent(page())
  expect(indexChanges(structuredClone(event), event)).toEqual({ roster: false, stats: false })
  const correction = structuredClone(event)
  correction.matches[0].result = 'b'
  expect(indexChanges(correction, event)).toEqual({ roster: true, stats: false })
  const final = { ...event, status: 'COMPLETED' }
  expect(indexChanges(final, event)).toEqual({ roster: true, stats: true })
  const score = structuredClone(final)
  score.matches[0].scoreB++
  expect(indexChanges(score, final)).toEqual({ roster: false, stats: true })
})
