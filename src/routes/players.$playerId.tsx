import { pageHead } from '../seo'
import { origin } from '../site'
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
    const player = data.player.name
    const path = '/players/' + data.player.id
    return {
      player,
      path,
      type: 'ProfilePage' as const,
      parent: ['Players', '/players'] as [string, string],
      title: player + ' · Riftbound player profile | Riftline',
      noindex: !data.events,
      description: !data.total
        ? player + ' · Riftbound tournament entries and match history.'
        : `${player} has a ${record(data)} match record and a ${data.rate} win rate across ${data.events} tracked Riftbound ${data.events === 1 ? 'tournament' : 'tournaments'}. See results and Legend rankings.`,
      image: origin + '/api/card?profile=' + data.player.id + '&v=' + data.total + '-' + data.wins,
    }
  },
  head: ({ loaderData }) => pageHead(loaderData),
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
