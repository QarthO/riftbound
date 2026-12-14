import { directoryReader } from './directory'
import { timed } from './timing'
import { legacyIndex, sameCompetition } from './legacy'
import { createHash } from 'node:crypto'
import { rosterEvent, type PlayerFeed, topPlayers } from '../players'
import {
  historyStats,
  type StatsSearch,
  eventStats,
  type StatsFeed,
  type StatsEvent,
} from '../stats'
import { careerFor, publicRoster, playerKey } from '../career'
import { optional, redis, connect } from './cache'
import { gzipSync, gunzipSync } from 'node:zlib'
import { DateTime, Effect, Schema as S } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { createPool, type RowDataPacket } from 'mysql2/promise'
import {
  ScoresUnavailable,
  disqualified,
  type GameResult,
  type Match,
  type Player,
  type Round,
  type Snapshot,
  type Tournament,
  type Venue,
} from '../model'

import { eventInfo, NA, EU, CN, WORLDS, featured, validId, official, cardPool } from '../events'
import {
  riot,
  takeRequest,
  userAgent,
  recordFailure,
  expectedStart,
  searchEvents,
  UpstreamError,
  eventData,
} from './riot'
import { sample, compatible, type Sample } from '../history'
import stuttgart from './stuttgart.json'
// Public full_address and coordinates on the archived UVS event linked in stuttgart.info.url.
const europe: Tournament = {
  ...(stuttgart as Tournament),
  venue: {
    label: 'Messepiazza 1, 70629 Stuttgart, Germany',
    address: {
      streetAddress: 'Messepiazza 1',
      addressLocality: 'Stuttgart',
      postalCode: '70629',
      addressCountry: 'DE',
    },
    geo: { latitude: 48.6936903, longitude: 9.1926685 },
  },
}

const minute = 60_000
const now = () => DateTime.toEpochMillis(DateTime.nowUnsafe())
const millis = (value: string) => DateTime.toEpochMillis(DateTime.makeUnsafe(value))

const count = S.Int.check(S.isGreaterThanOrEqualTo(0))
const percentage = S.NumberFromString.check(S.isBetween({ minimum: 0, maximum: 1 }))
const team = S.Struct({
  esportsTeamId: S.NonEmptyString,
  players: S.optional(S.Array(S.Struct({ displayName: S.NullOr(S.String) }))),
})
const outcome = S.Struct({
  ...team.fields,
  outcome: S.Literals(['WIN', 'LOSS', 'TIE', 'DRAW']),
})
const match = S.Struct({
  esportsMatchId: S.NonEmptyString,
  tableNumber: S.optional(S.NullOr(count)),
  structuralId: S.optional(S.NullOr(S.String)),
  teams: S.NullOr(S.Array(S.NullOr(team))),
  teamOutcomes: S.NullOr(S.Array(outcome)),
  games: S.NullOr(
    S.Array(
      S.Struct({
        number: count,
        // Byes have Flight references to the parent match outcome in each game.
        teamOutcomes: S.NullOr(S.Array(S.Union([outcome, S.String]))),
      }),
    ),
  ),
})
const round = S.Struct({
  roundNumber: count,
  status: S.NonEmptyString,
  startedAt: S.NullOr(S.String),
  roundDuration: S.NullOr(count),
  matches: S.NullOr(S.Array(match)),
  endOfRoundStandings: S.NullOr(
    S.Array(
      S.Struct({
        ...team.fields,
        rank: count,
        matchPoints: count,
        matchWins: count,
        matchLosses: count,
        matchDraws: count,
        opponentMatchWinPercentage: percentage,
        gameWinPercentage: percentage,
        opponentGameWinPercentage: percentage,
      }),
    ),
  ),
})
const person = S.Struct({
  id: S.NonEmptyString,
  displayName: S.NullOr(S.String),
  tagLine: S.NullOr(S.String),
  tournamentConfig: S.NullOr(
    S.Struct({ deck: S.NullOr(S.Struct({ legend: S.NullOr(S.String) })) }),
  ),
})

const tournament = S.Struct({
  id: S.NonEmptyString,
  updatedAt: S.NonEmptyString,
  status: S.NonEmptyString,
  name: S.optional(S.String),
  startsAt: S.optional(S.String),
  visibility: S.optional(S.String),
  tournamentLocation: S.optional(
    S.NullOr(
      S.Struct({
        city: S.optional(S.NullOr(S.String)),
        adminArea1: S.optional(S.NullOr(S.String)),
        countryCode: S.optional(S.NullOr(S.String)),
        // Optional venue details must never invalidate a score update.
        line1: S.optional(S.Unknown),
        line2: S.optional(S.Unknown),
        postalCode: S.optional(S.Unknown),
        formattedAddress: S.optional(S.Unknown),
        latitude: S.optional(S.Unknown),
        longitude: S.optional(S.Unknown),
      }),
    ),
  ),
  config: S.optional(
    S.Struct({
      __typename: S.Literal('RiftboundTournamentConfig'),
      format: S.NullOr(S.String),
      playerFormat: S.NullOr(S.String),
      tournamentType: S.String,
      participantCapacity: S.NullOr(count),
      roundCount: S.NullOr(count),
      secondSwissStage: S.NullOr(
        S.Struct({ roundCount: count, entryPointThreshold: S.NullOr(count) }),
      ),
      finalBracketStage: S.NullOr(S.Struct({ participantCount: count })),
    }),
  ),
  tournamentRegistrants: S.optional(
    S.NullOr(S.Array(S.Struct({ status: S.String, player: S.NullOr(person) }))),
  ),
  tournamentParticipants: S.Array(
    S.Struct({ ...team.fields, status: S.String, player: S.NullOr(person) }),
  ),
  stages: S.Array(
    S.Struct({
      sections: S.Array(
        S.Struct({
          type: S.NonEmptyString,
          rounds: S.NullOr(S.Array(round)),
        }),
      ),
    }),
  ),
})
const decodeTournament = S.decodeUnknownSync(tournament)

// Only log our own validation messages. Schema and JSON errors can include raw page data.
class EventDataError extends Error {}

// Only read JSON in the public page's React server component stream. No script evaluation.
export function parseEvent(html: string, expected = NA): Tournament {
  const chunks = html.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)
  const stream = Array.from(chunks, ([, raw]) => JSON.parse(raw!)[1]).join('')
  for (const line of stream.split('\n')) {
    if (!line.includes('"__typename":"CompeteTournament"')) continue
    let event: unknown
    JSON.parse(line.slice(line.indexOf(':') + 1), (_, value) => {
      if (value?.__typename === 'CompeteTournament' && value.id === expected) event = value
      return value
    })
    if (event) {
      const parsed = decodeTournament({ ...event, tournamentRegistrants: undefined })
      if (expected !== NA && (!parsed.config || !parsed.name || !parsed.startsAt))
        throw new EventDataError('Not a Riftbound event')
      return normalize(parsed)
    }
  }
  throw new EventDataError('Missing tournament in event page')
}

export function publicEvent(data: unknown, id: string) {
  const response = eventData(data)
  const results = response.data.competeTournaments
  if (!results.length && !response.errors?.length) throw new ScoresUnavailable(404)
  const source = decodeTournament(results[0])
  if (source.id !== id || !source.config || !source.name || !source.startsAt)
    throw new EventDataError('Unexpected tournament')
  return normalize(source)
}
function publicVenue(source: typeof tournament.Type): Venue | undefined {
  // A featured tournament can still be unlisted on the source site.
  const loc = source.tournamentLocation
  if (source.visibility !== 'LISTED' || !loc) return
  const text = (value: unknown) =>
    typeof value === 'string' ? value.trim() || undefined : undefined
  const street = text(loc.line1)
  const city = text(loc.city)
  const country = text(loc.countryCode)
  if (!street || !city || !country) return
  const streetAddress = [street, text(loc.line2)].filter(Boolean).join(', ')
  const region = text(loc.adminArea1)
  const postalCode = text(loc.postalCode)
  const { latitude, longitude } = loc
  return {
    label:
      text(loc.formattedAddress) ??
      [streetAddress, city, region, postalCode, country].filter(Boolean).join(', '),
    address: {
      streetAddress,
      addressLocality: city,
      addressRegion: region,
      postalCode,
      addressCountry: country,
    },
    geo:
      typeof latitude === 'number' &&
      Math.abs(latitude) <= 90 &&
      typeof longitude === 'number' &&
      Math.abs(longitude) <= 180
        ? { latitude, longitude }
        : undefined,
  }
}
function normalize(source: typeof tournament.Type): Tournament {
  const c = source.config
  const loc = source.tournamentLocation
  const start = source.startsAt ?? ''
  const name = source.name ?? ''
  const info = featured[source.id]
    ? { ...featured[source.id] }
    : {
        id: source.id,
        name,
        city: [loc?.city, loc?.adminArea1, loc?.countryCode].filter(Boolean).join(', '),
        start,
        url: official(source.id),
        type: c?.tournamentType ?? 'OTHER',
        format: c?.format ?? 'OTHER',
        team: c?.playerFormat === 'TWO_V_TWO',
        pool: cardPool(start, name),
        capacity: c?.participantCapacity ?? undefined,
        swiss: (c?.roundCount ?? 0) + (c?.secondSwissStage?.roundCount ?? 0),
        cut: c?.finalBracketStage?.participantCount ?? 0,
        dayOne: c?.secondSwissStage ? (c.roundCount ?? undefined) : undefined,
        threshold: c?.secondSwissStage?.entryPointThreshold ?? undefined,
        listed: source.visibility === 'LISTED',
      }
  if (!Number.isFinite(Date.parse(info.start))) throw new EventDataError('Missing date')

  const teams = new Map<string, string>()
  const players: Player[] = []
  for (const { player, esportsTeamId, status } of source.tournamentParticipants) {
    if (teams.has(esportsTeamId)) continue
    const group = info.team || !player
    const id = group ? esportsTeamId : player.id
    teams.set(esportsTeamId, id)
    players.push({
      id,
      name: (group ? undefined : player.displayName) || player?.displayName || 'Unnamed entrant',
      tag: group ? '' : (player.tagLine ?? ''),
      legend: group ? null : (player.tournamentConfig?.deck?.legend ?? null),
      status,
    })
  }
  if (!players.length && source.status === 'UNSTARTED')
    for (const { player, status } of source.tournamentRegistrants ?? []) {
      if (player && status === 'REGISTERED' && !players.some((p) => p.id === player.id))
        players.push({
          id: player.id,
          name: player.displayName || 'Registered player',
          tag: player.tagLine ?? '',
          legend: null,
          status,
        })
    }
  const playerId = (id: string) => {
    const player = teams.get(id)
    if (!player) throw new EventDataError('Missing tournament participant')
    return player
  }
  const rounds: Round[] = []
  const matches: Match[] = []
  // PlayRiftbound normally numbers both Swiss days consecutively within one section.
  let swiss = 0
  for (const section of source.stages.flatMap((stage) => stage.sections)) {
    const cut = section.type === 'SINGLE_ELIM'
    const offset = cut ? (source.id === NA ? 12 : swiss) : swiss
    if (cut && source.id !== NA) info.swiss = offset
    for (const r of section.rounds ?? []) {
      const number = offset + r.roundNumber
      if (!cut) swiss = Math.max(swiss, number)
      const pairs: Match[] = []
      for (const m of r.matches ?? []) {
        if (info.team)
          for (const t of m.teams ?? []) {
            const p = players.find((x) => x.id === t?.esportsTeamId)
            if (p && t?.players?.length)
              p.name =
                t.players
                  .map((x) => x.displayName)
                  .filter(Boolean)
                  .join(' + ') || p.name
          }
        const ids = (m.teams ?? []).flatMap((t) => (t ? [t.esportsTeamId] : []))
        // Future elimination matches can be seeded one side at a time.
        if (cut && (ids.length < 2 || ids.some((id) => !teams.has(id)))) continue
        const [left, right] = ids
        if (ids.length !== 2 || !left || !right || left === right)
          throw new EventDataError('Invalid pairing')
        const bye = right.startsWith('bye-opponent-')
        const result = (rows: typeof m.teamOutcomes): GameResult | null => {
          if (!rows?.length) return null
          const a = rows.find((t) => t.esportsTeamId === left)?.outcome
          const b = rows.find((t) => t.esportsTeamId === right)?.outcome
          if (a === 'WIN' && b === 'LOSS') return 'a'
          if (a === 'LOSS' && b === 'WIN') return 'b'
          // Riot can award losses to both sides, at both game and match level.
          if (a === 'LOSS' && b === 'LOSS') return 'double-loss'
          if (a === b && (a === 'TIE' || a === 'DRAW')) return 'draw'
          throw new EventDataError(
            `Inconsistent outcomes at round ${number}, table ${m.tableNumber ?? 'unknown'}: ${a}/${b}`,
          )
        }
        const games: Match['games'] = []
        for (const g of [...(m.games ?? [])].sort((a, b) => a.number - b.number)) {
          const win = bye
            ? 'a'
            : result(g.teamOutcomes?.filter((row) => typeof row !== 'string') ?? null)
          if (win) games.push(win)
        }
        pairs.push({
          id: m.esportsMatchId,
          round: number,
          table: m.tableNumber ?? null,
          a: playerId(left),
          b: bye ? null : playerId(right),
          scoreA: games.filter((x) => x === 'a').length,
          scoreB: games.filter((x) => x === 'b').length,
          games,
          // Swiss match.status can still be IN_PROGRESS after the final result.
          result: bye ? 'bye' : result(m.teamOutcomes),
          ...(m.structuralId ? { slot: m.structuralId } : {}),
        })
      }
      if (!pairs.length) continue
      matches.push(...pairs)
      rounds.push({
        number,
        stage: cut ? 3 : info.dayOne && number > info.dayOne ? 2 : 1,
        status: r.status,
        startedAt: r.startedAt,
        duration: r.roundDuration ?? 0,
        standings: (r.endOfRoundStandings ?? [])
          .map((row) => ({
            playerId: playerId(row.esportsTeamId),
            rank: row.rank,
            points: row.matchPoints,
            wins: row.matchWins,
            losses: row.matchLosses,
            draws: row.matchDraws,
            omw: row.opponentMatchWinPercentage,
            gw: row.gameWinPercentage,
            ogw: row.opponentGameWinPercentage,
          }))
          .sort((a, b) => a.rank - b.rank),
      })
    }
  }
  return validate({
    info,
    venue: publicVenue(source),
    players,
    matches,
    rounds: rounds.sort((a, b) => a.number - b.number),
    updatedAt: source.updatedAt,
    status: source.status,
  })
}

// Keep the strict first-round baseline for the original NA snapshot
// while allowing corrected outcomes and re-pairings in the current round.
function validate(event: Tournament, previous?: Tournament) {
  if (
    ((event.info?.id ?? NA) === NA &&
      (event.players.length < 350 || event.matches.filter((m) => m.round === 1).length < 175)) ||
    event.rounds.length > 128 ||
    new Set(event.players.map((p) => p.id)).size !== event.players.length ||
    new Set(event.matches.map((m) => m.id)).size !== event.matches.length ||
    event.rounds.some(
      (r, i) =>
        r.number <= (event.rounds[i - 1]?.number ?? 0) ||
        r.number > 128 ||
        (r.startedAt && !Number.isFinite(millis(r.startedAt))),
    ) ||
    !Number.isFinite(millis(event.updatedAt))
  ) {
    throw new EventDataError('Incomplete event data')
  }
  if (!previous) return event
  if (millis(event.updatedAt) < millis(previous.updatedAt))
    throw new EventDataError('Superseded event data')
  for (const old of previous.rounds) {
    const round = event.rounds.find((r) => r.number === old.number)
    if (!round) throw new EventDataError('Missing published round')
    if (old.status !== 'FINALIZED') continue
    if (old.standings.length && !round.standings.length)
      throw new EventDataError('Missing finalized standings')
    const countPairs = (snapshot: Tournament) =>
      snapshot.matches.filter((m) => m.round === old.number).length
    if (countPairs(event) < countPairs(previous))
      throw new EventDataError('Missing finalized pairings')
  }
  return event
}

const fetchEvent = Effect.fn('PlayRiftbound.fetchEvent')(
  function* (id: string, prior?: Tournament) {
    // Upcoming tournaments use the roster operation directly. Published score pages include byes.
    let roster: Tournament | undefined
    const starts =
      prior?.status === 'UNSTARTED' ? prior.info?.start : !prior ? expectedStart(id) : undefined
    if (id !== NA && starts && Date.parse(starts) > now() + minute) {
      const data = yield* riot('GetCompeteTournamentForRiftboundPlayer', { tournamentId: id })
      const event = yield* Effect.try({
        try: () => publicEvent(data, id),
        catch: (error) =>
          error instanceof ScoresUnavailable ? error : new EventDataError('Invalid roster'),
      })
      if (event.status === 'UNSTARTED') return event
      roster = event
    }
    if (!(yield* Effect.promise(() => takeRequest(false))))
      return yield* Effect.fail(new UpstreamError(503))
    const client = yield* HttpClient.HttpClient
    const response = yield* client.get(official(id), {
      headers: {
        accept: 'text/html',
        'user-agent': userAgent,
      },
    })
    if (response.status !== 200) {
      yield* Effect.promise(() => recordFailure(response.status, response.headers['retry-after']))
      return yield* Effect.fail(new UpstreamError(response.status, response.headers['retry-after']))
    }
    const html = yield* response.text
    // Published pages add the actual bye pairings omitted by the raw player operation.
    // Pre-event pages have no score payload, so use the public roster query instead.
    if (id !== NA) {
      try {
        return parseEvent(html, id)
      } catch {
        if (roster) return roster
        const data = yield* riot('GetCompeteTournamentForRiftboundPlayer', { tournamentId: id })
        return yield* Effect.try({
          try: () => publicEvent(data, id),
          catch: (error) =>
            error instanceof ScoresUnavailable
              ? error
              : new EventDataError('Tournament unavailable or invalid'),
        })
      }
    }
    return yield* Effect.try({
      try: () => parseEvent(html),
      catch: (cause) =>
        cause instanceof EventDataError
          ? cause
          : new EventDataError(
              cause instanceof SyntaxError
                ? 'Invalid event page JSON'
                : 'Event data failed schema validation',
            ),
    })
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout('18 seconds'),
)

function retryDelay(error: unknown, failures: number) {
  const delay = Math.min(15, 2 ** (failures - 1)) * minute
  if (!(error instanceof UpstreamError)) return delay
  const hint = error.retryAfter
  const requested =
    hint && /^\d+$/.test(hint) ? Number(hint) * 1000 : hint ? Date.parse(hint) - now() : 0
  return Math.max(delay, requested || 0, [403, 429].includes(error.status) ? 5 * minute : 0)
}

function interval(event: Tournament) {
  if (event.status === 'COMPLETED')
    return now() - Date.parse(event.updatedAt) > 2 * 86400000 ? 1440 * minute : 60 * minute
  const until = Date.parse(event.info?.start ?? '') - now()
  if (event.status === 'UNSTARTED' && until > 3600000)
    return until > 86400000 ? 60 * minute : 15 * minute
  return minute
}

function unpack(blob: Buffer) {
  const snapshot: Snapshot = JSON.parse(gunzipSync(blob).toString())
  validate(snapshot.event)
  millis(snapshot.checkedAt)
  return snapshot
}

function createCache() {
  const mysql = process.env.MYSQL_URL
    ? createPool({
        uri: process.env.MYSQL_URL,
        // Kiln's private database network uses the MySQL image's self-signed
        // certificates. Require encryption for caching_sha2_password.
        ssl: process.env.MYSQL_CA
          ? { ca: process.env.MYSQL_CA, rejectUnauthorized: true }
          : {
              rejectUnauthorized: !/^database-[0-9a-f]{12}$/.test(
                new URL(process.env.MYSQL_URL).hostname,
              ),
            },
        connectTimeout: 3000,
        connectionLimit: 2,
        queueLimit: 4,
      })
    : undefined
  let initialized = false
  let reportedPersistence = false
  async function database() {
    if (!mysql) throw new Error('Missing pool')
    if (!initialized) {
      await mysql.query(`CREATE TABLE IF NOT EXISTS riftbound_snapshots (
        revision VARCHAR(48) PRIMARY KEY,
        checked_at CHAR(24) NOT NULL,
        payload MEDIUMBLOB NOT NULL,
        INDEX latest (checked_at)
      )`)
      await mysql.query(`CREATE TABLE IF NOT EXISTS riftbound_events (
        event_id VARCHAR(24) PRIMARY KEY,
        checked_at CHAR(24) NOT NULL,
        payload MEDIUMBLOB NOT NULL,
        sample MEDIUMBLOB,
        INDEX latest (checked_at)
      )`)
      await mysql.query(`CREATE TABLE IF NOT EXISTS riftbound_rosters (
        player_id VARBINARY(100) NOT NULL,
        event_id VARCHAR(24) NOT NULL,
        checked_at CHAR(24) NOT NULL,
        PRIMARY KEY (player_id,event_id),
        INDEX by_event (event_id,checked_at)
      )`)
      initialized = true
    }
    return mysql
  }
  // The empty ID marks an indexed revision, even for empty or unlisted events.
  // Results always come from the current verified snapshot, never from old membership rows.
  async function indexRoster(snapshot: Snapshot) {
    const { event, checkedAt } = snapshot
    const ids = publicRoster(event) ? event.players.map((p) => p.id) : []
    const rows = ['', ...ids].map((id) => [id, eventInfo(event).id, checkedAt])
    await (
      await database()
    ).query(
      'INSERT INTO riftbound_rosters (player_id,event_id,checked_at) VALUES ? ON DUPLICATE KEY UPDATE checked_at=GREATEST(checked_at,?)',
      [rows, checkedAt],
    )
  }
  let filling: Promise<void> | undefined
  async function fillRosters() {
    const db = await database()
    let cursor = ''
    for (;;) {
      const [rows] = await db.query<RowDataPacket[]>(
        `SELECT e.event_id,e.payload FROM riftbound_events e LEFT JOIN riftbound_rosters r ON r.event_id=e.event_id AND r.player_id='' AND r.checked_at=e.checked_at WHERE r.event_id IS NULL AND e.event_id>? ORDER BY e.event_id LIMIT 20`,
        [cursor],
      )
      for (const row of rows) await indexRoster(unpack(row.payload))
      if (rows.length < 20) return
      cursor = rows.at(-1)!.event_id
    }
  }
  async function playerEvents(id: string) {
    if (!mysql) return []
    return (
      (await optional('Player history', async () => {
        await (filling ??= fillRosters().catch((error) => {
          filling = undefined
          throw error
        }))
        const [rows] = await (
          await database()
        ).execute<RowDataPacket[]>(
          'SELECT e.payload FROM riftbound_rosters r JOIN riftbound_events e ON e.event_id=r.event_id AND e.checked_at=r.checked_at WHERE r.player_id=?',
          [id],
        )
        return rows.map((row) => unpack(row.payload).event)
      })) ?? []
    )
  }
  async function history() {
    if (!mysql) return []
    return (
      (await optional('History', async () => {
        const [rows] = await (
          await database()
        ).query<RowDataPacket[]>(
          'SELECT sample FROM riftbound_events WHERE sample IS NOT NULL ORDER BY checked_at DESC LIMIT 100',
        )
        return rows.map((row) => JSON.parse(gunzipSync(row.sample).toString()) as Sample)
      })) ?? []
    )
  }
  // Read only changed snapshots, in bounded batches. Stats use compact samples
  // while the player directory also needs rosters with no published Legend.
  function archiveIndex<T>(column: 'payload' | 'sample', decode: (blob: Buffer) => T | null) {
    const summaries = new Map<string, { checked: string; value: T | null }>()
    const condition = column === 'sample' ? ' WHERE sample IS NOT NULL' : ''
    return async () => {
      if (!mysql) return { events: [] as T[], stale: false }
      const ready = await optional('Archive ' + column, async () => {
        const db = await database()
        const [list] = await db.query<RowDataPacket[]>(
          'SELECT event_id,checked_at FROM riftbound_events' + condition,
        )
        const ids = new Set(list.map((r) => r.event_id as string))
        for (const key of summaries.keys()) if (!ids.has(key)) summaries.delete(key)
        const changed = list.filter(
          (row) => summaries.get(row.event_id)?.checked !== row.checked_at,
        )
        for (let i = 0; i < changed.length; i += 24) {
          const [rows] = await db.query<RowDataPacket[]>(
            'SELECT event_id,checked_at,' + column + ' FROM riftbound_events WHERE event_id IN (?)',
            [changed.slice(i, i + 24).map((r) => r.event_id)],
          )
          for (const row of rows) {
            summaries.set(row.event_id, {
              checked: row.checked_at,
              value: row[column] ? decode(row[column]) : null,
            })
          }
        }
        return true
      })
      const events: T[] = []
      for (const item of summaries.values()) if (item.value !== null) events.push(item.value)
      return { events, stale: !ready }
    }
  }
  const historicalEvents = archiveIndex<StatsEvent>('sample', (blob) =>
    eventStats(JSON.parse(gunzipSync(blob).toString()) as Sample),
  )
  const rosterEvents = archiveIndex('payload', (blob) => rosterEvent(unpack(blob).event))
  function forEvent(id: string) {
    const key = 'riftbound:v1:' + id
    async function restore() {
      const results = await Promise.all([
        redis &&
          optional('Redis read', async () => {
            const blob = await (await connect()).get(key)
            return blob ? unpack(Buffer.from(blob, 'base64')) : undefined
          }),
        mysql &&
          optional('MySQL read', async () => {
            const [rows] = await (
              await database()
            ).query<RowDataPacket[]>(
              id === NA
                ? 'SELECT payload FROM riftbound_snapshots ORDER BY checked_at DESC LIMIT 2'
                : 'SELECT payload FROM riftbound_events WHERE event_id=?',
              id === NA ? [] : [id],
            )
            for (const row of rows) {
              try {
                return unpack(row.payload)
              } catch {
                console.warn('[scores] Bad snapshot skipped')
              }
            }
          }),
      ])
      return results.sort((a, b) => (b?.checkedAt ?? '').localeCompare(a?.checkedAt ?? ''))[0]
    }
    async function persist(snapshot: Snapshot, previous?: Tournament) {
      const extra = track(snapshot.event)
      // A successful check updates checkedAt even if no public result changed.
      // Compare the fields used by each index, including corrections made
      // without a new upstream revision.
      const change = indexChanges(snapshot.event, previous)
      if (change.stats) statsUntil = 0
      if (change.roster) invalidateDirectory()
      if (!mysql && !redis) return
      const blob = gzipSync(JSON.stringify(snapshot), { level: 3 })
      const [redisWrite, sqlWrite] = await Promise.all([
        redis &&
          optional('Redis write', async () =>
            (await connect()).set(key, blob.toString('base64'), id === NA ? {} : { EX: 86400 }),
          ),
        // Store each distinct tournament revision only once, even overnight.
        mysql &&
          optional('MySQL write', async () =>
            id !== NA
              ? (await database()).execute(
                  `INSERT INTO riftbound_events(event_id,checked_at,payload,sample) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE checked_at=?,payload=?,sample=?`,
                  [id, snapshot.checkedAt, blob, extra, snapshot.checkedAt, blob, extra],
                )
              : (await database()).execute(
                  `INSERT INTO riftbound_snapshots (revision, checked_at, payload) VALUES (?,?,?)
        ON DUPLICATE KEY UPDATE checked_at=?, payload=?`,
                  [snapshot.event.updatedAt, snapshot.checkedAt, blob, snapshot.checkedAt, blob],
                ),
          ),
      ])
      if (sqlWrite && id !== NA) await optional('Roster index', () => indexRoster(snapshot))
      if (!reportedPersistence && (!redis || redisWrite) && (!mysql || sqlWrite)) {
        console.info('[scores] Snapshot saved', {
          mysql: Boolean(sqlWrite),
          redis: Boolean(redisWrite),
        })
        reportedPersistence = true
      }
    }
    async function reserve() {
      if (!redis) return true
      // Cover rolling deploys and multiple app workers with one shared request budget.
      return (
        (await optional(
          'Redis lease',
          async () => !!(await (await connect()).set(key + ':poll', '1', { NX: true, PX: minute })),
        )) ?? true
      )
    }
    async function defer(ms: number) {
      if (redis && ms > minute)
        await optional('Redis cooldown', async () =>
          (await connect()).set(key + ':poll', '1', { PX: ms }),
        )
    }
    return { restore, persist, reserve, defer }
  }

  return { forEvent, history, playerEvents, historicalEvents, rosterEvents }
}
const archive = new Map<string, Sample>()
function track(event: Tournament) {
  const info = event.info
  if (
    !info?.listed ||
    event.status !== 'COMPLETED' ||
    !event.players.some((p) => p.legend) ||
    !event.matches.length
  ) {
    if (info) archive.delete(info.id)
    return null
  }
  if (archive.size >= 100 && !archive.has(info.id)) archive.delete(archive.keys().next().value!)
  const compact = sample(event)
  archive.set(info.id, compact)
  return gzipSync(JSON.stringify(compact))
}
const shared = createCache()
function createStore(id: string) {
  const cache = shared.forEvent(id)
  let accessed = now()

  let unavailable: 404 | 503 = 503
  let current: Snapshot | undefined
  let inFlight: Promise<void> | undefined
  let hydrated: Promise<void> | undefined
  let next = 0
  let failures = 0
  let timer: NodeJS.Timeout | undefined

  async function restore() {
    const saved = await cache.restore()
    if (saved && (!current || current.checkedAt < saved.checkedAt)) {
      current = saved
      failures = 0
      next = millis(saved.checkedAt) + interval(saved.event)
    }
  }

  async function poll() {
    if (!(await cache.reserve())) {
      await restore()
      next = Math.max(next, now() + 5000)
      return
    }
    try {
      const event = await Effect.runPromise(fetchEvent(id, current?.event))
      if (current) validate(event, current.event)
      if (failures || event.rounds.length !== current?.event.rounds.length) {
        console.info('[scores] Synced PlayRiftbound', {
          round: event.rounds.at(-1)?.number,
          matches: event.matches.length,
          updatedAt: event.updatedAt,
        })
      }
      const previous = current?.event
      current = { event, checkedAt: DateTime.formatIso(DateTime.nowUnsafe()), stale: false }
      failures = 0
      next = now() + interval(event)
      await Promise.all([cache.persist(current, previous), cache.defer(interval(event))])
    } catch (error) {
      // Storage may still have been starting on the first health request.
      if (!current) await restore()
      unavailable =
        (error instanceof UpstreamError || error instanceof ScoresUnavailable) &&
        error.status === 404
          ? 404
          : 503
      const delay = retryDelay(error, ++failures)
      next = now() + delay
      console.warn(
        '[scores] Refresh failed',
        error instanceof UpstreamError || error instanceof ScoresUnavailable
          ? error.status
          : error instanceof EventDataError
            ? error.message
            : 'network error',
        'retry in',
        delay,
        'ms',
      )
      // Keep the minute lease, but let a corrected build retry a local parsing failure
      // without inheriting the old process's backoff. Always share upstream cooldowns.
      if (!(error instanceof EventDataError)) await cache.defer(delay)
    }
  }

  function schedule() {
    if (id !== NA && (now() - accessed > 120000 || current?.event.status !== 'IN_PROGRESS')) return
    timer = setTimeout(
      () => {
        timer = undefined
        void update()
      },
      Math.min(2_147_000_000, Math.max(1, next - now())),
    ).unref()
  }

  function update() {
    if (inFlight) return inFlight
    if (now() < next) {
      if (!timer) schedule()
      return
    }
    clearTimeout(timer)
    inFlight = poll()
      .catch(() => {
        failures++
        next = now() + minute
        console.warn('[scores] Poll interrupted')
      })
      .finally(() => {
        inFlight = undefined
        schedule()
      })
    return inFlight
  }

  async function read(manual: boolean) {
    accessed = now()
    await (hydrated ??= restore())
    const pending = update()
    if (!current || manual) await pending
    const result = snapshot()
    if (!result) throw new ScoresUnavailable(unavailable)
    return result
  }
  function snapshot() {
    if (!current) return
    return failures || now() > millis(current.checkedAt) + interval(current.event) + 30_000
      ? { ...current, stale: true }
      : current
  }
  return Object.assign(read, { peek: () => current?.event, snapshot })
}

const stores = new Map<string, ReturnType<typeof createStore>>()
const announced = new Map<string, Snapshot>()
// Resolve announced events only when Riot actually lists a unique matching championship.
const links = new Map<string, { until: number; lookup: Promise<string | undefined> }>()
async function linkedEvent(id: string) {
  const value = links.get(id)
  if (value && value.until > now()) return value.lookup
  const china = id === CN
  const params = new URLSearchParams({
    lat: china ? '23.129' : '31.231',
    lng: china ? '113.264' : '121.474',
    from: china ? '2027-01-01' : '2027-01-21',
    type: featured[id].type,
  })
  const lookup = searchEvents(params)
    .then(({ items }) => {
      const hits = items.filter((t) => isChampionship(id, t))
      return hits.length === 1 ? hits[0].id : undefined
    })
    .catch(() => undefined)
  links.set(id, { until: now() + 15 * minute, lookup })
  return lookup
}
export function isChampionship(id: string, t: import('../events').EventInfo) {
  const expected = featured[id]
  const day = new Date(Date.parse(t.start) + 8 * 3600000).toISOString().slice(0, 10)
  return (
    t.type === expected.type &&
    day === expected.start &&
    (id === CN ? /Guangzhou|广州/i : /Shanghai|上海/i).test(t.city)
  )
}
let hydration: Promise<void> | undefined
export async function readSnapshot(id = NA, manual = false): Promise<Snapshot> {
  if (!validId(id)) throw Error('Invalid tournament')
  if (featured[id] && id !== NA) {
    if (id === CN || id === WORLDS) {
      const linked = await linkedEvent(id)
      if (linked) {
        const live = await readSnapshot(linked, manual).catch(() => undefined)
        if (live?.event.info && isChampionship(id, live.event.info)) {
          const info = { ...live.event.info, id, pool: featured[id].pool, date: featured[id].date }
          return { ...live, event: { ...live.event, info } }
        }
      }
    }
    let snap = announced.get(id)
    if (!snap) {
      const event: Tournament =
        id === EU
          ? europe
          : {
              info: featured[id],
              status: 'UNSTARTED',
              updatedAt: '2026-12-14T00:00:00Z',
              players: [],
              matches: [],
              rounds: [],
            }
      snap = { event, checkedAt: event.updatedAt, stale: false }
      announced.set(id, snap)
    }
    return snap
  }
  let read = stores.get(id)
  if (!read) {
    if (stores.size >= 128) {
      const oldest = [...stores.keys()].find((key) => key !== NA)
      if (oldest) stores.delete(oldest)
    }
    read = createStore(id)
  } else stores.delete(id)
  stores.set(id, read)
  const snap = await read(manual)
  if (!snap.event.info && id === NA) snap.event.info = featured[NA]
  if (snap.event.info?.id !== id) throw Error('Cache mismatch')
  return snap
}
export async function refreshSnapshot(id = NA) {
  return readSnapshot(id, true)
}
const samplesByEvent = new WeakMap<Tournament, Sample>()
function savedSample(event: Tournament) {
  let result = samplesByEvent.get(event)
  if (!result) {
    result = sample(event)
    samplesByEvent.set(event, result)
  }
  return result
}
export async function withHistory(id = NA): Promise<Snapshot> {
  const snapshot = await timed('scores.snapshot', () => readSnapshot(id))
  return timed('scores.history', () => attachHistory(id, snapshot))
}
async function attachHistory(id: string, snapshot: Snapshot): Promise<Snapshot> {
  const [na, china] = await Promise.all([
    id === NA ? snapshot : readSnapshot().catch(() => undefined),
    id === CN ? snapshot : id === WORLDS ? readSnapshot(CN).catch(() => undefined) : undefined,
  ])
  await (hydration ??= shared.history().then((rows) => {
    for (const row of rows)
      if (archive.size < 100 && !archive.has(row.info.id)) archive.set(row.info.id, row)
  }))
  const { legacy, linkedEurope } = await readIndex()
  const replacement = legacy.euNative
    ? (stores.get(legacy.euNative)?.peek() ??
      (await shared.forEvent(legacy.euNative).restore())?.event)
    : undefined
  const eu = replacement
    ? { ...replacement, info: { ...featured[EU], url: replacement.info!.url } }
    : linkedEurope
  const events = [eu, ...(na ? [na.event] : [])]
  const qualifiers = [...events, ...(china ? [china.event] : [])].flatMap((e) => {
    const cut = e.rounds.find((r) => r.stage === 3)
    if (!cut) return []
    const ids = new Set(e.matches.filter((m) => m.round === cut.number).flatMap((m) => [m.a, m.b]))
    if (ids.size !== 8 || ids.has(null)) return []
    return e.players
      .filter((p) => ids.has(p.id) && !disqualified(p))
      .map((player) => ({ event: e.info!.id, player }))
  })
  const info = snapshot.event.info!
  const samples = [
    ...events.filter((e) => e.info!.id !== id && compatible(info, e.info!)).map(savedSample),
    ...[...archive.values()].filter((s) => s.info.id !== legacy.euNative),
  ]
    .filter((s) => s.info.id !== id && s.info.url !== info.url && compatible(info, s.info))
    .sort((a, b) => a.info.start.localeCompare(b.info.start))
  return { ...snapshot, event: id === EU ? eu : snapshot.event, qualifiers, samples }
}

// Profiles use the saved index across every set and format. The health probe
// primes NA when the process starts. A profile never initiates an upstream poll.
const profileReads = new Map<string, Promise<Tournament[]>>()
export function readCareer(id: string) {
  return timed('players.profile', () => loadCareer(id))
}
async function loadCareer(id: string) {
  if (!playerKey(id)) return null
  const { legacy, feed, ranks } = await readIndex()
  id = legacy.links.get(id) ?? id
  const original = legacy.reverse.get(id)
  let request = profileReads.get(id)
  if (!request) {
    request = shared.playerEvents(id).finally(() => profileReads.delete(id))
    profileReads.set(id, request)
  }
  const [saved, na] = await Promise.all([
    request,
    stores.get(NA)?.peek() ??
      shared
        .forEvent(NA)
        .restore()
        .then((r) => r?.event),
  ])
  const warm = [...stores.values()].flatMap((store) => store.peek() ?? [])
  const history = legacy.entries.flatMap((e) => e.appearance(original ?? id) ?? [])
  const events = [
    ...history,
    ...(legacy.active.has(EU) ? [europe] : []),
    ...saved,
    ...(na ? [na] : []),
    ...warm,
  ]
  const career = careerFor(id, events, original)
  if (!career) return null
  const completed = (await readStats()).events
  for (const row of career.byLegend) {
    let positions = ranks.get(row.code)
    if (!positions) {
      const ids = new Set(
        completed.filter((e) => e.rows.some((r) => r.code === row.code)).map((e) => e.info.id),
      )
      const ranked = topPlayers(
        feed.events.filter((e) => ids.has(e.info.id)),
        row.code,
        Infinity,
      )
      positions = new Map(ranked.map((p) => [p.id, p.rank]))
      ranks.set(row.code, positions)
    }
    row.rank = positions.get(id)
  }
  return career
}

let statsUntil = 0
let statsFeed: Promise<StatsFeed> | undefined
const europeStats = eventStats(sample(europe))!
async function buildStats(): Promise<StatsFeed> {
  const saved = await shared.historicalEvents()
  const byId = new Map(saved.events.map((e) => [e.info.id, e]))
  const { legacy } = await readIndex()
  if (legacy.active.has(EU)) byId.set(EU, europeStats)
  for (const e of legacy.entries) if (e.stats) byId.set(e.event.info.id, e.stats)
  const na = stores.get(NA)?.peek() ?? (await shared.forEvent(NA).restore())?.event
  if (na?.status === 'COMPLETED') {
    const event = eventStats(sample(na))
    if (event) byId.set(NA, event)
  }
  // Cover development without MySQL and recently completed events during DB outages.
  for (const current of stores.values()) {
    const event = current.peek()
    if (!event?.info || event.info.id === NA) continue
    const item =
      event.status === 'COMPLETED' && event.info.listed && event.players.some((p) => p.legend)
        ? eventStats(sample(event))
        : null
    if (item) byId.set(event.info.id, item)
    else byId.delete(event.info.id)
  }
  const events = [...byId.values()].sort((a, b) => a.info.start.localeCompare(b.info.start))
  const revision = createHash('sha256').update(JSON.stringify(events)).digest('hex').slice(0, 16)
  return { events, revision, stale: saved.stale || !na }
}
export function readStats() {
  if (!statsFeed || statsUntil <= now()) {
    statsUntil = now() + 5 * minute
    statsFeed = timed('stats.rebuild', buildStats)
      .then((feed) => {
        if (feed.stale) statsUntil = Math.min(statsUntil, now() + 30000)
        return feed
      })
      .catch((error) => {
        statsUntil = 0
        throw error
      })
  }
  return statsFeed
}

export function indexChanges(event: Tournament, previous?: Tournament) {
  const roster =
    !previous || JSON.stringify(rosterEvent(previous)) !== JSON.stringify(rosterEvent(event))
  const completed = event.status === 'COMPLETED' || previous?.status === 'COMPLETED'
  const stats =
    completed &&
    (roster ||
      !previous ||
      JSON.stringify(savedSample(previous)) !== JSON.stringify(savedSample(event)))
  return { roster, stats }
}
export const readPage = directoryReader(readDirectory)
let warmDirectory: ReturnType<typeof setTimeout> | undefined
function invalidateDirectory() {
  directoryUntil = 0
  // Coalesce simultaneous event updates. Build the default lookup before
  // the next visitor asks for it, using only persisted and in-memory scores.
  if (warmDirectory || !directory) return
  warmDirectory = setTimeout(() => {
    warmDirectory = undefined
    void readPage(new URLSearchParams()).catch(() => undefined)
  }, 1500)
  warmDirectory.unref()
}
let directoryUntil = 0
let directory: ReturnType<typeof buildDirectory> | undefined
async function buildDirectory() {
  const saved = await shared.rosterEvents()
  const byId = new Map(saved.events.map((event) => [event.info.id, event]))
  const na = stores.get(NA)?.peek() ?? (await shared.forEvent(NA).restore())?.event
  for (const event of [na, ...[...stores.values()].map((s) => s.peek())]) {
    if (!event) continue
    const result = rosterEvent(event)
    if (result) byId.set(result.info.id, result)
    else byId.delete(eventInfo(event).id)
  }
  const legacy = legacyIndex(rosterEvent(europe)!, [...byId.values()])
  for (const e of legacy.rosters) byId.set(e.info.id, e)
  const events = [...byId.values()].sort((a, b) => b.info.start.localeCompare(a.info.start))
  const revision = createHash('sha256').update(JSON.stringify(events)).digest('hex').slice(0, 16)
  const feed: PlayerFeed = { events, revision, stale: saved.stale || !na }
  const linkedEurope = {
    ...europe,
    players: europe.players.map((p) =>
      legacy.links.has(p.id) ? { ...p, profileId: legacy.links.get(p.id) } : p,
    ),
  }
  return { feed, legacy, linkedEurope, ranks: new Map<string, Map<string, number>>() }
}
export async function readDirectory() {
  return (await readIndex()).feed
}
function readIndex() {
  if (!directory || directoryUntil <= now()) {
    directoryUntil = now() + 5 * minute
    directory = timed('players.rebuild', buildDirectory)
      .then((data) => {
        if (data.feed.stale) directoryUntil = Math.min(directoryUntil, now() + 30000)
        return data
      })
      .catch((error) => {
        directoryUntil = 0
        throw error
      })
  }
  return directory
}
export function readLeaders(where: StatsSearch, all = false, zone = 'UTC') {
  return timed('stats.leaders', () => loadLeaders(where, all, zone))
}
async function loadLeaders(where: StatsSearch, all: boolean, zone: string) {
  const [feed, players] = await Promise.all([readStats(), readDirectory()])
  const { events, code } = historyStats(feed.events, where, zone)
  const ids = new Set(events.map((e) => e.info.id))
  return {
    rows: code
      ? topPlayers(
          players.events.filter((e) => ids.has(e.info.id)),
          code,
          all ? Infinity : 5,
        )
      : [],
    stale: players.stale || feed.stale,
  }
}

// One historical city per 12-hour slot across the deployment. A full sweep
// takes 6.5 days and shares the finder cache, budget and Riot cooldown.
const venues: Record<string, [number, number]> = {
  Houston: [29.76, -95.37],
  Bologna: [44.49, 11.34],
  'Las Vegas': [36.17, -115.14],
  Lille: [50.63, 3.06],
  Atlanta: [33.75, -84.39],
  Sydney: [-33.87, 151.21],
  Vancouver: [49.28, -123.12],
  Utrecht: [52.09, 5.12],
  Hartford: [41.76, -72.68],
  Barcelona: [41.39, 2.17],
  Singapore: [1.35, 103.82],
  'Los Angeles': [34.05, -118.24],
  Stuttgart: [48.78, 9.18],
}
let lastSlot = -1
export function checkMigration() {
  const slot = Math.floor(now() / (720 * minute))
  if (
    lastSlot === slot ||
    !redis ||
    !process.env.MYSQL_URL ||
    process.env.RIFTLINE_UVS_BRIDGE === 'off'
  )
    return
  lastSlot = slot
  void optional('Migration check', async () => {
    if (!(await (await connect()).set('riftbound:uvs:' + slot, '1', { NX: true, EX: 86400 })))
      return
    const { legacy } = await readIndex()
    const cities = Object.keys(venues)
    const city = cities[slot % cities.length]
    const old =
      city === 'Stuttgart'
        ? featured[EU]
        : legacy.entries.find((e) => e.event.info.city === city)?.event.info
    if (!old || !legacy.active.has(old.id)) return
    const [lat, lng] = venues[city]
    const from = new Date(Date.parse(old.start) - 2 * 86400000).toISOString().slice(0, 10)
    const page = await searchEvents(
      new URLSearchParams({ lat: String(lat), lng: String(lng), from, type: 'REGIONAL' }),
    )
    const matches = page.items.filter((t) => sameCompetition({ ...old, city }, t))
    if (matches.length === 1) await readSnapshot(matches[0].id)
  })
}

export function publicSnapshots() {
  return [...stores.values()].flatMap((store) => {
    const snapshot = store.snapshot()
    return snapshot?.event.info?.listed ? [snapshot] : []
  })
}
