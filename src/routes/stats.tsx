import { pageHead } from '../seo'
import { origin } from '../site'
import { useClock } from '../ui/useClock'
import { useStars } from '../ui/useStars'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { useQuery, queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import {
  statsSearch,
  statsSubject,
  statsUrl,
  statsCard,
  type StatsSearch,
  unpackStats,
  type packStats,
} from '../stats'
import { StatsPage } from '../ui/StatsPage'

const load = createIsomorphicFn()
  .server(async () => (await import('../server/stats-page')).readStatsPage())
  .client(async () => {
    const res = await fetch('/api/stats?compact=1')
    if (!res.ok) throw Error('Legend history unavailable')
    return res.json() as Promise<ReturnType<typeof packStats>>
  })
const leadersLoad = createIsomorphicFn()
  .server(async ({ where, all, zone }: { where: StatsSearch; all: boolean; zone: string }) =>
    (await import('../server/store')).readLeaders(where, all, zone),
  )
  .client(async ({ where, all, zone }: { where: StatsSearch; all: boolean; zone: string }) => {
    const url = new URL(statsUrl(where), window.location.origin)
    url.pathname = '/api/leaders'
    if (zone !== 'UTC') url.searchParams.set('tz', zone)
    if (all) url.searchParams.set('all', '1')
    const res = await fetch(url)
    if (!res.ok) throw Error('Rankings unavailable')
    return res.json() as ReturnType<typeof import('../server/store').readLeaders>
  })
const leadersQuery = (where: StatsSearch, all = false, zone = 'UTC') =>
  queryOptions({
    queryKey: ['leaders', where, all, zone],
    queryFn: () => leadersLoad({ where, all, zone }),
    staleTime: 300000,
    refetchInterval: 300000,
  })
const decoded = new WeakMap<ReturnType<typeof packStats>, ReturnType<typeof unpackStats>>()
function decode(feed: ReturnType<typeof packStats>) {
  let result = decoded.get(feed)
  if (!result) {
    result = unpackStats(feed)
    decoded.set(feed, result)
  }
  return result
}
const history = queryOptions({
  queryKey: ['stats'],
  queryFn: () => load(),
  select: decode,
  staleTime: 300000,
  refetchInterval: 300000,
})
export const Route = createFileRoute('/stats')({
  validateSearch: statsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const [feed] = await Promise.all([
      context.queryClient.ensureQueryData(history),
      import.meta.env.SSR && !deps.vs && context.queryClient.prefetchQuery(leadersQuery(deps)),
    ])
    const card = statsCard(decode(feed), deps)
    const url = origin + statsUrl(deps)
    const image = new URL('/api/card', url)
    image.search = new URL(url).search
    image.searchParams.set('stats', '1')
    image.searchParams.set('v', feed.revision)
    const subject = statsSubject(deps)
    return {
      title: deps.legend
        ? subject + ' · Riftbound Legend stats | Riftline'
        : 'Riftbound Legend win rates and matchups | Riftline',
      description: deps.legend
        ? subject + ' · ' + card.description
        : 'Compare Riftbound Legend win rates, field share, head-to-head records and top players by set, tournament type and date.',
      path: statsUrl({ legend: deps.legend, vs: deps.vs }),
      parent: deps.legend ? (['Legend stats', '/stats'] as [string, string]) : undefined,
      socialPath: statsUrl(deps),
      type: 'CollectionPage' as const,
      noindex: !!deps.legend && !card.matches,
      image: image.href,
    }
  },
  head: ({ loaderData }) => pageHead(loaderData),
  component: Stats,
})
function Stats() {
  const where = Route.useSearch()
  const { saved } = useStars()
  const clock = useClock()
  const zone = where.from || where.to ? clock.zone : 'UTC'
  const leaders = useQuery({ ...leadersQuery(where, false, zone), enabled: !where.vs })
  const full = useQuery({ ...leadersQuery(where, true, zone), enabled: !!saved.size && !where.vs })
  const go = Route.useNavigate()
  const { data, isError } = useSuspenseQuery(history)
  return (
    <StatsPage
      feed={data}
      saved={saved}
      leaders={full.data ?? leaders.data}
      failed={isError}
      where={where}
      change={(search) => void go({ search, resetScroll: false })}
      go={(tour) => void go({ to: '/', search: { tour } })}
    />
  )
}
