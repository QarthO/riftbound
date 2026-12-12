import { gzipSync, gunzipSync } from 'node:zlib'
import { DateTime, Effect, Schema as S } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { createPool, type RowDataPacket } from 'mysql2/promise'
import { createClient } from 'redis'
import type { GameResult, Match, Player, Round, Snapshot, Tournament } from '../model'

const eventId = '117670866933751199'
const url = 'https://playriftbound.com/en-US/events/' + eventId
const key = 'riftbound:v1:' + eventId
const minute = 60_000
const now = () => DateTime.toEpochMillis(DateTime.nowUnsafe())
const millis = (value: string) => DateTime.toEpochMillis(DateTime.makeUnsafe(value))

const count = S.Int.check(S.isGreaterThanOrEqualTo(0))
const percentage = S.NumberFromString.check(S.isBetween({ minimum: 0, maximum: 1 }))
const team = S.Struct({ esportsTeamId: S.NonEmptyString })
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
const tournament = S.Struct({
  id: S.Literal(eventId),
  updatedAt: S.NonEmptyString,
  status: S.Literals(['IN_PROGRESS', 'COMPLETED']),
  tournamentParticipants: S.Array(
    S.Struct({
      ...team.fields,
      status: S.NonEmptyString,
      player: S.Struct({
        id: S.NonEmptyString,
        displayName: S.NonEmptyString,
        tagLine: S.NullOr(S.String),
        tournamentConfig: S.NullOr(
          S.Struct({
            deck: S.NullOr(S.Struct({ legend: S.NullOr(S.String) })),
          }),
        ),
      }),
    }),
  ),
  stages: S.Array(
    S.Struct({
      sections: S.Array(
        S.Struct({
          type: S.Literals(['SWISS', 'SINGLE_ELIM']),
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
export function parseEvent(html: string): Tournament {
  const chunks = html.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)
  const stream = Array.from(chunks, ([, raw]) => JSON.parse(raw!)[1]).join('')
  for (const line of stream.split('\n')) {
    if (!line.includes('"__typename":"CompeteTournament"')) continue
    let event: unknown
    JSON.parse(line.slice(line.indexOf(':') + 1), (_, value) => {
      if (value?.__typename === 'CompeteTournament' && value.id === eventId) event = value
      return value
    })
    if (event) return normalize(decodeTournament(event))
  }
  throw new EventDataError('Missing tournament in event page')
}

function normalize(source: typeof tournament.Type): Tournament {
  const teams = new Map<string, string>()
  const players: Player[] = source.tournamentParticipants.map(
    ({ player, esportsTeamId, status }) => {
      teams.set(esportsTeamId, player.id)
      return {
        id: player.id,
        name: player.displayName,
        tag: player.tagLine ?? '',
        legend: player.tournamentConfig?.deck?.legend ?? null,
        status,
      }
    },
  )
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
    const offset = cut ? 12 : swiss
    for (const r of section.rounds ?? []) {
      const number = offset + r.roundNumber
      if (!cut) swiss = Math.max(swiss, number)
      const pairs: Match[] = []
      for (const m of r.matches ?? []) {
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
        stage: cut ? 3 : number > 6 ? 2 : 1,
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
    players,
    matches,
    rounds: rounds.sort((a, b) => a.number - b.number),
    updatedAt: source.updatedAt,
    status: source.status,
  })
}

// This event already has a full first round. Reject partial/cached older pages
// while allowing corrected outcomes and re-pairings in the current round.
function validate(event: Tournament, previous?: Tournament) {
  if (
    event.players.length < 350 ||
    !event.rounds.length ||
    event.rounds.length > 15 ||
    event.matches.filter((m) => m.round === 1).length < 175 ||
    new Set(event.players.map((p) => p.id)).size !== event.players.length ||
    new Set(event.matches.map((m) => m.id)).size !== event.matches.length ||
    event.rounds.some(
      (r, i) =>
        r.number <= (event.rounds[i - 1]?.number ?? 0) ||
        r.number > 15 ||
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

class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter?: string,
  ) {
    super('PlayRiftbound HTTP ' + status)
  }
}

const fetchEvent = Effect.fn('PlayRiftbound.fetchEvent')(
  function* () {
    const client = yield* HttpClient.HttpClient
    const response = yield* client.get(url, {
      headers: {
        accept: 'text/html',
        'user-agent': 'RiftboundSpectator/1.0 (+https://riftbound.qdev.gg)',
      },
    })
    if (response.status !== 200) {
      return yield* Effect.fail(new UpstreamError(response.status, response.headers['retry-after']))
    }
    const html = yield* response.text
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

const interval = (event?: Tournament) => (event?.status === 'COMPLETED' ? 60 * minute : minute)

// Cache failures are independent. A stalled DB must never block score updates.
async function optional<T>(name: string, run: () => Promise<T>): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 4000)
      }),
    ])
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : ''
    console.warn('[scores] ' + name + ' unavailable', /^[A-Z0-9_]+$/.test(code) ? code : '')
  } finally {
    clearTimeout(timer)
  }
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
  const redis = process.env.REDIS_URL
    ? createClient({
        url: process.env.REDIS_URL,
        socket: { connectTimeout: 2500, reconnectStrategy: false },
        disableOfflineQueue: true,
      }).on('error', () => console.warn('[scores] Redis disconnected'))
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
      initialized = true
    }
    return mysql
  }
  async function connect() {
    if (!redis) throw new Error('Missing Redis')
    if (!redis.isOpen) await redis.connect()
    return redis
  }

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
            'SELECT payload FROM riftbound_snapshots ORDER BY checked_at DESC LIMIT 2',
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
  async function persist(snapshot: Snapshot) {
    if (!mysql && !redis) return
    const blob = gzipSync(JSON.stringify(snapshot), { level: 3 })
    const [redisWrite, sqlWrite] = await Promise.all([
      redis &&
        optional('Redis write', async () => (await connect()).set(key, blob.toString('base64'))),
      // Store each distinct tournament revision only once, even overnight.
      mysql &&
        optional('MySQL write', async () =>
          (await database()).execute(
            `INSERT INTO riftbound_snapshots (revision, checked_at, payload) VALUES (?,?,?)
        ON DUPLICATE KEY UPDATE checked_at=?, payload=?`,
            [snapshot.event.updatedAt, snapshot.checkedAt, blob, snapshot.checkedAt, blob],
          ),
        ),
    ])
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

function createStore() {
  const cache = createCache()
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
      const event = await Effect.runPromise(fetchEvent())
      if (current) validate(event, current.event)
      if (failures || event.rounds.length !== current?.event.rounds.length) {
        console.info('[scores] Synced PlayRiftbound', {
          round: event.rounds.at(-1)?.number,
          matches: event.matches.length,
          updatedAt: event.updatedAt,
        })
      }
      current = { event, checkedAt: DateTime.formatIso(DateTime.nowUnsafe()), stale: false }
      failures = 0
      next = now() + interval(event)
      await Promise.all([cache.persist(current), cache.defer(interval(event))])
    } catch (error) {
      // Storage may still have been starting on the first health request.
      if (!current) await restore()
      const delay = retryDelay(error, ++failures)
      next = now() + delay
      console.warn(
        '[scores] Refresh failed',
        error instanceof UpstreamError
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

  return async function read(manual: boolean) {
    await (hydrated ??= restore())
    const pending = update()
    if (!current || manual) await pending
    if (!current) throw new Error('Tournament scores temporarily unavailable')
    return failures || now() > millis(current.checkedAt) + interval(current.event) + 30_000
      ? { ...current, stale: true }
      : current
  }
}

// Shared by SSR, API requests and background refresh, including split server bundles.
const singleton = globalThis as typeof globalThis & {
  riftboundScores?: ReturnType<typeof createStore>
}
const store = () => (singleton.riftboundScores ??= createStore())

export async function readSnapshot(): Promise<Snapshot> {
  return store()(false)
}
export async function refreshSnapshot(): Promise<Snapshot> {
  return store()(true)
}
