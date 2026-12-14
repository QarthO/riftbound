import { origin } from '../site'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { optional, redis, connect } from './cache'
import { DateTime, Effect, Schema as S } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { cardPool, official, type EventInfo } from '../events'

// Public, player-facing persisted operations used by PlayRiftbound's event finder.
const operations = {
  CompeteTournamentSearch: '868030f676276bec926c740aada7129713d4097f6e2dd7c3a0451c4fb43852eb',
  GetCompeteTournamentForRiftboundPlayer:
    '441cc1f52832e9b9b9e8d786ef1b01b37feda57ba80da1472bef902ad4a014c7',
}
export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter?: string,
  ) {
    super('PlayRiftbound HTTP ' + status)
  }
}
const now = () => DateTime.toEpochMillis(DateTime.nowUnsafe())
export const userAgent = `Riftline/1.0 (+${origin})`
const budgetKey = 'riftbound:riot:requests'
const cooldownKey = 'riftbound:riot:cooldown'
let pauseUntil = 0
let recent: number[] = []
// Riftline's own ceiling, shared by score pages and both public operations. Keep
// capacity for score traffic even if the finder is receiving many distinct searches.
export async function takeRequest(search: boolean) {
  const time = now()
  const limit = search ? 30 : 48,
    burst = search ? 5 : 8
  recent = recent.filter((t) => time - t < 60000)
  if (
    time < pauseUntil ||
    recent.length >= limit ||
    recent.filter((t) => time - t < 1000).length >= burst
  )
    return false
  recent.push(time)
  if (!redis) return true
  const allowed = await optional('Riot budget', async () =>
    (await connect()).eval(
      `
 if redis.call('EXISTS',KEYS[2])==1 then return 0 end
 local t=tonumber(ARGV[1])
 redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',t-60000)
 if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[2]) or redis.call('ZCOUNT',KEYS[1],t-999,'+inf')>=tonumber(ARGV[3]) then return 0 end
 redis.call('ZADD',KEYS[1],t,ARGV[4])
 redis.call('EXPIRE',KEYS[1],61)
 return 1`,
      {
        keys: [budgetKey, cooldownKey],
        arguments: [String(time), String(limit), String(burst), randomUUID()],
      },
    ),
  )
  return allowed === 1 || (allowed === undefined && recent.length <= 12)
}
export async function recordFailure(status: number, hint?: string) {
  const time = now()
  const requested = hint && /^\d+$/.test(hint) ? time + Number(hint) * 1000 : Date.parse(hint ?? '')
  const until = Math.max([403, 429].includes(status) ? time + 300000 : 0, requested || 0)
  if (until <= time) return
  pauseUntil = Math.max(pauseUntil, until)
  if (redis)
    await optional('Riot cooldown', async () =>
      (await connect()).eval(
        `
 if redis.call('PTTL',KEYS[1])<tonumber(ARGV[1]) then redis.call('SET',KEYS[1],'1','PX',ARGV[1]) end
 return 1`,
        { keys: [cooldownKey], arguments: [String(until - time)] },
      ),
    )
}
export const riot = Effect.fn('Riftbound.publicQuery')(
  function* (operationName: keyof typeof operations, variables: unknown) {
    if (!(yield* Effect.promise(() => takeRequest(operationName === 'CompeteTournamentSearch'))))
      return yield* Effect.fail(new UpstreamError(503))
    const params = new URLSearchParams({
      operationName,
      variables: JSON.stringify(variables),
      extensions: JSON.stringify({
        persistedQuery: { version: 1, sha256Hash: operations[operationName] },
      }),
    })
    const client = yield* HttpClient.HttpClient
    const res = yield* client.get('https://playriftbound.com/api/gql?' + params, {
      headers: {
        'content-type': 'application/json',
        'apollographql-client-name': 'Riftline',
        'apollographql-client-version': '1.0',
        'user-agent': userAgent,
      },
    })
    if (res.status !== 200) {
      const hint = res.headers['retry-after']
      yield* Effect.promise(() => recordFailure(res.status, hint))
      return yield* Effect.fail(new UpstreamError(res.status, hint))
    }
    return yield* res.json
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout('18 seconds'),
)

export const eventData = S.decodeUnknownSync(
  S.Struct({
    data: S.Struct({ competeTournaments: S.Array(S.Unknown) }),
    errors: S.optional(S.Array(S.Unknown)),
  }),
)
const hit = S.Struct({
  id: S.NonEmptyString,
  name: S.String,
  startsAt: S.String,
  tournamentLocation: S.NullOr(
    S.Struct({ city: S.NullOr(S.String), adminArea1: S.NullOr(S.String) }),
  ),
  config: S.Struct({
    format: S.NullOr(S.String),
    playerFormat: S.NullOr(S.String),
    participantCapacity: S.NullOr(S.Number),
    tournamentType: S.String,
  }),
  registrantCounts: S.Array(S.Struct({ status: S.String, count: S.Number })),
})
const searchData = S.decodeUnknownSync(
  S.Struct({
    data: S.Struct({
      competeTournamentSearch: S.Struct({
        edges: S.Array(S.Struct({ node: S.Struct({ tournament: hit }) })),
        pageInfo: S.Struct({ endCursor: S.NullOr(S.String), hasNextPage: S.Boolean }),
      }),
    }),
  }),
)
type Page = { items: EventInfo[]; next: string | null; stale?: boolean }
type Saved = { until: number; page: Page }
const cache = new Map<string, { until: number; result: Promise<Page>; last?: Saved }>()
const starts = new Map<string, string>()
export function expectedStart(id: string) {
  return starts.get(id)
}
const ttl = 10 * 60_000
async function cachedPage(
  key: string,
  load: () => Promise<Page>,
  entry: { until: number; last?: Saved },
) {
  const client = redis && (await optional('Search cache', connect))
  const read = async () => {
    const value = client && (await optional('Search read', () => client.get(key)))
    return value ? (JSON.parse(value) as Saved) : undefined
  }
  try {
    const saved = await read()
    if (saved) {
      entry.last = saved
      if (saved.until > now()) {
        entry.until = saved.until
        return saved.page
      }
    }
    if (
      client &&
      (await optional('Search lease', () =>
        client.set(key + ':lock', '1', { NX: true, EX: 30 }),
      )) === null
    ) {
      if (!entry.last)
        for (let i = 0; i < 12; i++) {
          await wait(250)
          const fresh = await read()
          if (fresh) {
            entry.last = fresh
            entry.until = fresh.until
            return fresh.page
          }
        }
      throw Error('Search pending')
    }
    const page = await load()
    entry.last = { until: now() + ttl, page }
    if (client)
      await optional('Search write', () =>
        client.set(key, JSON.stringify(entry.last), { EX: 86400 }),
      )
    return page
  } catch (error) {
    entry.until = now() + 30_000
    if (entry.last && entry.last.until > now() - 86400000)
      return { ...entry.last.page, stale: true }
    throw error
  }
}
export function searchEvents(params: URLSearchParams) {
  const lat = Number(params.get('lat')),
    lng = Number(params.get('lng')),
    date = params.get('from') ?? '',
    after = params.get('after') ?? '',
    type = params.get('type') ?? ''
  if (
    !params.get('lat') ||
    !params.get('lng') ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    !/^20\d\d-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    !/^[\w+/=-]{0,300}$/.test(after) ||
    !/^[A-Z_]{0,40}$/.test(type)
  )
    throw Error('Invalid search')
  const args = {
    sport: 'rb',
    first: 50,
    after: after || undefined,
    filter: {
      rb: {
        coords: { latitude: +lat.toFixed(3), longitude: +lng.toFixed(3) },
        distanceMeters: 160934,
        startDate: date + 'T00:00:00Z',
        types: type ? [type] : undefined,
      },
    },
  }
  const key = 'riftbound:search:' + createHash('sha256').update(JSON.stringify(args)).digest('hex')
  const saved = cache.get(key)
  if (saved && saved.until > now()) return saved.result
  const entry = { until: now() + ttl, last: saved?.last }
  const result = cachedPage(
    key,
    () =>
      Effect.runPromise(riot('CompeteTournamentSearch', args)).then((data) => {
        const { edges, pageInfo } = searchData(data).data.competeTournamentSearch
        const items = edges.map(({ node: { tournament: t } }) => ({
          id: t.id,
          name: t.name,
          start: t.startsAt,
          url: official(t.id),
          type: t.config.tournamentType,
          format: t.config.format ?? 'OTHER',
          team: t.config.playerFormat === 'TWO_V_TWO',
          pool: cardPool(t.startsAt, t.name),
          capacity: t.config.participantCapacity ?? undefined,
          registered: t.registrantCounts.find((r) => r.status === 'REGISTERED')?.count ?? 0,
          city: [t.tournamentLocation?.city, t.tournamentLocation?.adminArea1]
            .filter(Boolean)
            .join(', '),
        }))
        return { items, next: pageInfo.hasNextPage ? pageInfo.endCursor : null }
      }),
    entry,
  ).then((page) => {
    for (const item of page.items) {
      if (starts.size >= 5000) starts.delete(starts.keys().next().value!)
      starts.set(item.id, item.start)
    }
    return page
  })
  if (cache.size >= 200) cache.delete(cache.keys().next().value!)
  cache.set(key, Object.assign(entry, { result }))
  return result
}
