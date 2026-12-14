import { createFileRoute } from '@tanstack/react-router'
import { directoryQuery } from '../directory-query'
import { PlayersPage } from '../ui/PlayersPage'
export const Route = createFileRoute('/players/')({
  loader: async ({ context }) => {
    await context.queryClient.ensureInfiniteQueryData(directoryQuery())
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
  return <PlayersPage go={(tour) => void go({ to: '/', search: { tour } })} />
}
