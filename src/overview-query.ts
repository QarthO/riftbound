import { createIsomorphicFn } from '@tanstack/react-start'
import { queryOptions, infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query'
import type { Overview } from './overview'
const load = createIsomorphicFn()
  .server(async () => (await import('./server/overview')).readOverview())
  .client(async () => {
    const r = await fetch('/api/overview')
    if (!r.ok) throw Error('Overview unavailable')
    return r.json() as Promise<Overview>
  })
export const overviewQuery = queryOptions({
  queryKey: ['overview'],
  queryFn: () => load(),
  staleTime: 30000,
  refetchInterval: 60000,
})

type Search = {
  zone?: string
  latitude?: number
  longitude?: number
  date: string
  type: string
  q?: string
}
const paramsFor = ({ zone, latitude, longitude, date, type, q }: Search, after: string) =>
  new URLSearchParams({
    ...(latitude != null && longitude != null
      ? { lat: String(latitude), lng: String(longitude) }
      : {}),
    from: date,
    ...(zone ? { tz: zone } : {}),
    ...(q ? { q } : {}),
    after,
    type,
  })
const loadEvents = createIsomorphicFn()
  .server(async (input: { search: Search; after: string; signal: AbortSignal }) => {
    const params = paramsFor(input.search, input.after)
    return params.has('lat')
      ? (await import('./server/finder')).cityPage(params, input.signal)
      : (await import('./server/overview')).trackedPage(params)
  })
  .client(
    async ({ search, after, signal }: { search: Search; after: string; signal: AbortSignal }) => {
      const res = await fetch('/api/events?' + paramsFor(search, after), { signal })
      if (!res.ok) throw Error('Event finder unavailable')
      return res.json() as ReturnType<typeof import('./server/riot').searchEvents>
    },
  )
export const finderQuery = (search: Search) =>
  infiniteQueryOptions({
    queryKey: ['events', search],
    initialPageParam: '',
    placeholderData: keepPreviousData,
    queryFn: ({ signal, pageParam }) => loadEvents({ search, after: pageParam, signal }),
    getNextPageParam: (last) => last.next,
    staleTime: search.latitude != null ? 300000 : 60000,
    refetchInterval: search.latitude != null ? false : 120000,
  })
