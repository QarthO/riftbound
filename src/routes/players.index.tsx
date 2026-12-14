import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import type { PlayerFeed } from '../players'
import { PlayersPage } from '../ui/PlayersPage'

const load = createIsomorphicFn()
  .server(async () => (await import('../server/store')).readDirectory())
  .client(async () => {
    const r = await fetch('/api/players')
    if (!r.ok) throw Error('Player directory unavailable')
    return r.json() as Promise<PlayerFeed>
  })
const directory = queryOptions({
  queryKey: ['players'],
  queryFn: () => load(),
  staleTime: 60000,
  refetchInterval: 120000,
})
export const Route = createFileRoute('/players/')({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(directory)
  },
  head: () => ({
    meta: [
      { title: 'Players | Riftline' },
      { property: 'og:title', content: 'Riftbound players | Riftline' },
      { property: 'og:url', content: 'https://riftbound.qdev.gg/players' },
      {
        name: 'description',
        content: 'Find Riftbound players, tournament results and Legend records.',
      },
    ],
  }),
  component: Players,
})
function Players() {
  const go = Route.useNavigate()
  const { data, isError } = useSuspenseQuery(directory)
  return (
    <PlayersPage
      feed={data}
      failed={isError}
      go={(tour) => void go({ to: '/', search: { tour } })}
    />
  )
}
