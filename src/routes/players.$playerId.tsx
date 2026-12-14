import { createFileRoute, notFound } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { type Career, playerKey } from '../career'
import { CareerPage } from '../ui/Career'
import { record } from '../presentation'
const getProfile = createIsomorphicFn()
  .server(async (id: string) => (await import('../server/store')).readCareer(id))
  .client(async (id: string) => {
    const res = await fetch('/api/players/' + encodeURIComponent(id))
    if (res.status === 404) return null
    if (!res.ok) throw Error('Profile unavailable')
    return res.json() as Promise<Career>
  })
const profile = (id: string) =>
  queryOptions({
    queryKey: ['career', id],
    queryFn: () => getProfile(id),
    staleTime: 30000,
    refetchInterval: 75000,
  })
export const Route = createFileRoute('/players/$playerId')({
  loader: async ({ params, context }) => {
    const id = params.playerId
    if (!playerKey(id)) throw notFound()
    const data = await context.queryClient.ensureQueryData(profile(id))
    if (!data) throw notFound()
    const title = data.player.name + ' · Player profile | Riftline'
    const description =
      record(data) + ' · ' + data.rate + ' win rate · ' + data.events + ' tournaments played'
    const url = 'https://riftbound.qdev.gg/players/' + id
    const image =
      'https://riftbound.qdev.gg/api/card?profile=' + id + '&v=' + data.total + '-' + data.wins
    return { title, description, url, image }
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
  component: PlayerPage,
  notFoundComponent: () => (
    <main className="empty">
      <h2>Player not found</h2>
      <a href="/events">Browse tournaments</a>
    </main>
  ),
})
function PlayerPage() {
  const { playerId } = Route.useParams()
  const { data } = useSuspenseQuery(profile(playerId))
  const navigate = Route.useNavigate()
  if (!data) throw notFound()
  return <CareerPage data={data} go={(tour) => void navigate({ to: '/', search: { tour } })} />
}
