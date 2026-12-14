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
let pauseUntil = 0
let recent: number[] = []
export function takeRequest() {
  const time = now()
  recent = recent.filter((t) => time - t < 60000)
  if (time < pauseUntil || recent.length >= 60) return false
  recent.push(time)
  return true
}
export const riot = Effect.fn('Riftbound.publicQuery')(
  function* (operationName: keyof typeof operations, variables: unknown) {
    const time = now()
    if (!takeRequest()) return yield* Effect.fail(new UpstreamError(429))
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
        'user-agent': 'RiftboundSpectator/1.0 (+https://riftbound.qdev.gg)',
      },
    })
    if (res.status !== 200) {
      const hint = res.headers['retry-after']
      if (res.status === 429 || res.status === 403)
        pauseUntil = Math.max(
          time + 300000,
          (hint && /^\d+$/.test(hint) ? time + Number(hint) * 1000 : Date.parse(hint ?? '')) || 0,
        )
      return yield* Effect.fail(new UpstreamError(res.status, hint))
    }
    return yield* res.json
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout('18 seconds'),
)

export const eventData = S.decodeUnknownSync(
  S.Struct({ data: S.Struct({ competeTournaments: S.Array(S.Unknown) }) }),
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
const cache = new Map<
  string,
  { until: number; result: Promise<{ items: EventInfo[]; next: string | null }> }
>()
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
  const key = JSON.stringify(args)
  const saved = cache.get(key)
  if (saved && saved.until > now()) return saved.result
  const result = Effect.runPromise(riot('CompeteTournamentSearch', args))
    .then((data) => {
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
    })
    .catch((e) => {
      cache.delete(key)
      throw e
    })
  if (cache.size >= 200) cache.delete(cache.keys().next().value!)
  cache.set(key, { until: now() + 300000, result })
  return result
}
