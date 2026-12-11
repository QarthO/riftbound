import { createFileRoute } from '@tanstack/react-router'
import { scores } from '../data'
import { parseLocation, titleFor } from '../presentation'
import { App } from '../ui/App'
const origin = 'https://riftbound.qdev.gg'
export const Route = createFileRoute('/')({
  validateSearch: parseLocation,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const { event } = await context.queryClient.ensureQueryData(scores)
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(deps))
      if (value != null) params.set(key, String(value))
    const url = origin + '/' + (params.size ? '?' + params : '')
    const image =
      origin +
      '/api/card?' +
      new URLSearchParams(
        deps.player ? { player: deps.player } : deps.match ? { match: deps.match } : {},
      )
    return { title: titleFor(event, deps) + ' | Riftline', url, image }
  },
  head: ({ loaderData: d }) =>
    d
      ? {
          meta: [
            { title: d.title },
            { property: 'og:type', content: 'website' },
            { property: 'og:title', content: d.title },
            { property: 'og:url', content: d.url },
            { property: 'og:image', content: d.image },
            { property: 'og:image:type', content: 'image/jpeg' },
            { property: 'og:image:width', content: '1200' },
            { property: 'og:image:height', content: '480' },
            { name: 'twitter:card', content: 'summary_large_image' },
            { name: 'twitter:image', content: d.image },
          ],
        }
      : {},
  component: Home,
})
function Home() {
  const search = Route.useSearch()
  const go = Route.useNavigate()
  return (
    <App
      where={search}
      change={(next, resetScroll = false) => void go({ search: next, resetScroll })}
    />
  )
}
