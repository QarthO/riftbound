import { dayKey } from '../time'
import { Hub } from '../ui/Hub'
import { finderQuery, overviewQuery } from '../overview-query'
import { overviewCard } from '../overview'
import { createFileRoute } from '@tanstack/react-router'
import { NA } from '../events'
import { scores } from '../data'
import { parseLocation, titleFor } from '../presentation'
import { preview } from '../preview'
import { pathFor } from '../paths'
import { App } from '../ui/App'
function isHub(where: ReturnType<typeof parseLocation>) {
  return !!where.tour || !Object.values(where).some(Boolean)
}
const origin = 'https://riftbound.qdev.gg'
export const Route = createFileRoute('/')({
  validateSearch: parseLocation,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    if (isHub(deps)) {
      const zone = import.meta.env.SSR ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone
      const [overview] = await Promise.all([
        context.queryClient.ensureQueryData(overviewQuery),
        deps.tour === 'events' &&
          context.queryClient
            .ensureInfiniteQueryData(
              finderQuery({
                date: dayKey(new Date().toISOString(), zone),
                zone: zone === 'UTC' ? undefined : zone,
                type: '',
              }),
            )
            .catch(() => undefined),
      ])
      const card = overviewCard(overview, deps.tour)
      return {
        title: deps.tour ? card.title + ' | Riftline' : 'Riftline | Riftbound tournaments',
        socialTitle: card.title,
        description: card.description,
        url: origin + pathFor(deps),
        image: origin + '/api/card?overview=' + (deps.tour ?? 'home') + '&v=' + card.tag,
      }
    }
    const snapshot = await context.queryClient.ensureQueryData(scores(deps.event))
    const title = titleFor(snapshot.event, deps)
    // Only crawlers and direct page loads need the full social card. Avoid
    // building the same standings and matchup index twice on a tab change.
    const card = import.meta.env.SSR
      ? preview(snapshot, deps)
      : {
          tag: snapshot.event.updatedAt,
          stale: snapshot.stale,
          title,
          description: snapshot.event.info?.name ?? title,
        }
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(deps))
      if (value != null) params.set(key, String(value))
    const url = origin + pathFor(deps)
    params.delete('share')
    params.set('v', card.tag)
    const image = origin + '/api/card?' + params
    const description = (card.stale ? 'Last saved results · ' : '') + card.description
    return {
      title: title + ' | Riftline',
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
  if (isHub(search))
    return <Hub page={search.tour} go={(next) => void go({ search: next, resetScroll: true })} />
  return (
    <App
      key={search.event ?? NA}
      where={search}
      change={(next, resetScroll = false) => void go({ search: next, resetScroll })}
    />
  )
}
