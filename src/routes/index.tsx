import { dayKey } from '../time'
import { Hub } from '../ui/Hub'
import { finderQuery, overviewQuery } from '../overview-query'
import { overviewCard } from '../overview'
import { createFileRoute } from '@tanstack/react-router'
import { eventPage, pageHead } from '../seo'
import { origin } from '../site'
import { NA, eventInfo } from '../events'
import { scores } from '../data'
import { activePage, parseLocation, titleFor } from '../presentation'
import { preview } from '../preview'
import { pathFor } from '../paths'
import { App } from '../ui/App'
function isHub(where: ReturnType<typeof parseLocation>) {
  return !!where.tour || !Object.values(where).some(Boolean)
}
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
        title:
          deps.tour === 'worlds'
            ? 'Riftbound Worlds qualification tracker | Riftline'
            : deps.tour === 'events'
              ? 'Riftbound tournament finder and schedule | Riftline'
              : 'Riftline | Riftbound live scores, tournaments and Legend stats',
        type: 'CollectionPage' as const,
        socialTitle: card.title,
        description:
          deps.tour === 'worlds'
            ? `Track the ${overview.qualifiers.length} of 24 Riftbound World Showcase spots earned across North America, Europe and China. See qualifiers and the Shanghai schedule.`
            : deps.tour === 'events'
              ? 'Find upcoming Riftbound tournaments by city, date and format. Follow live rounds, regional qualifiers and championship results.'
              : 'Follow live Riftbound standings, match results, player histories and Legend win rates. Track upcoming tournaments and qualification for Worlds.',
        path: deps.tour ? '/' + deps.tour : '/',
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
          description: activePage(deps) + ' · ' + snapshot.event.players.length + ' players',
        }
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(deps))
      if (value != null) params.set(key, String(value))
    const info = eventInfo(snapshot.event)
    const socialPath = pathFor({ ...deps, event: info.id, share: undefined })
    params.delete('share')
    params.set('v', card.tag)
    const image = origin + '/api/card?' + params
    const description = (card.stale ? 'Last saved results · ' : '') + card.description
    return {
      title: title + ' | Riftline',
      socialTitle: card.title,
      description: [info.name, info.city, description].filter(Boolean).join(' · '),
      ...eventPage(info, deps),
      socialPath,
      image,
    }
  },
  head: ({ loaderData }) => pageHead(loaderData),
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
