import { pageHead } from '../seo'
import { createFileRoute } from '@tanstack/react-router'
import { directoryQuery } from '../directory-query'
import { PlayersPage } from '../ui/PlayersPage'
export const Route = createFileRoute('/players/')({
  loader: async ({ context }) => {
    await context.queryClient.ensureInfiniteQueryData(directoryQuery())
  },
  head: () =>
    pageHead({
      path: '/players',
      type: 'CollectionPage',
      title: 'Riftbound player directory and tournament records | Riftline',
      description:
        'Search by player name or Riot ID to find Riftbound tournament finishes, match history, win rates and Legend rankings.',
    }),
  component: Players,
})
function Players() {
  const go = Route.useNavigate()
  return <PlayersPage go={(tour) => void go({ to: '/', search: { tour } })} />
}
