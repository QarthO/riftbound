import { createFileRoute } from '@tanstack/react-router'
import { NA, WORLDS } from '../events'
import { scores } from '../data'
import { parseLocation, titleFor } from '../presentation'
import { preview } from '../preview'
import { pathFor } from '../paths'
import { App } from '../ui/App'
const origin = 'https://riftbound.qdev.gg'
export const Route = createFileRoute('/')({
  validateSearch: parseLocation,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const snapshot = await context.queryClient.ensureQueryData(
      scores(deps.tour ? WORLDS : deps.event),
    )
    const card = preview(snapshot, deps)
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(deps))
      if (value != null) params.set(key, String(value))
    const url = origin + pathFor(deps)
    params.delete('share')
    params.set('v', card.tag)
    const image = origin + '/api/card?' + params
    const description = (card.stale ? 'Last saved results · ' : '') + card.description
    return {
      title: titleFor(snapshot.event, deps) + ' | Riftline',
      socialTitle: card.title,
      description,
      url,
      image,
    }
  },
  head: ({ loaderData: d }) =>
    d
      ? {
          meta: [
            { title: d.title },
            { property: 'og:type', content: 'website' },
            { name: 'description', content: d.description },
            { property: 'og:site_name', content: 'Riftline' },
            { property: 'og:title', content: d.socialTitle },
            { property: 'og:description', content: d.description },
            { property: 'og:image:alt', content: d.socialTitle + ' · ' + d.description },
            { name: 'twitter:title', content: d.socialTitle },
            { name: 'twitter:description', content: d.description },
            { name: 'twitter:image:alt', content: d.socialTitle + ' · ' + d.description },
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
  errorComponent: () => (
    <main className="empty">
      <h2>Event unavailable</h2>
      <p>Check that the event ID is correct and that Riot has published it.</p>
      <a href="/events">Browse tournaments</a>
    </main>
  ),
  component: Home,
})
function Home() {
  const search = Route.useSearch()
  const go = Route.useNavigate()
  return (
    <App
      key={search.tour ? 'tour' : (search.event ?? NA)}
      where={search}
      change={(next, resetScroll = false) => void go({ search: next, resetScroll })}
    />
  )
}
