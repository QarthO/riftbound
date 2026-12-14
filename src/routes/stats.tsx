import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { statsSearch, statsUrl, statsCard, type StatsFeed } from '../stats'
import { StatsPage } from '../ui/StatsPage'

const load = createIsomorphicFn()
  .server(async () => (await import('../server/store')).readStats())
  .client(async () => {
    const res = await fetch('/api/stats')
    if (!res.ok) throw Error('Legend history unavailable')
    return res.json() as Promise<StatsFeed>
  })
const history = queryOptions({
  queryKey: ['stats'],
  queryFn: () => load(),
  staleTime: 300000,
  refetchInterval: 300000,
})
export const Route = createFileRoute('/stats')({
  validateSearch: statsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const feed = await context.queryClient.ensureQueryData(history)
    const card = statsCard(feed, deps)
    const url = 'https://riftbound.qdev.gg' + statsUrl(deps)
    const image = new URL('/api/card', url)
    image.search = new URL(url).search
    image.searchParams.set('stats', '1')
    image.searchParams.set('v', feed.revision)
    return {
      title: card.title + ' | Riftline',
      description: card.description,
      url,
      image: image.href,
    }
  },
  head: ({ loaderData: d }) =>
    d
      ? {
          meta: [
            { title: d.title },
            { name: 'description', content: d.description },
            { property: 'og:title', content: d.title },
            { property: 'og:description', content: d.description },
            { property: 'og:url', content: d.url },
            { property: 'og:image', content: d.image },
            { name: 'twitter:card', content: 'summary_large_image' },
          ],
        }
      : {},
  component: Stats,
})
function Stats() {
  const where = Route.useSearch()
  const go = Route.useNavigate()
  const { data, isError } = useSuspenseQuery(history)
  return (
    <StatsPage
      feed={data}
      failed={isError}
      where={where}
      change={(search) => void go({ search, resetScroll: false })}
      go={(tour) => void go({ to: '/', search: { tour } })}
    />
  )
}
