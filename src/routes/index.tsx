import { dayKey } from '../time'
import { Hub } from '../ui/Hub'
import { finderQuery, overviewQuery } from '../overview-query'
import { overviewCard } from '../overview'
import { ScoresUnavailable, type Tournament } from '../model'
import { createServerOnlyFn } from '@tanstack/react-start'
import { forecastFor } from '../server/forecast'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { eventLegendSummary, eventPage, pageHead } from '../seo'
import { origin } from '../site'
import { EU, NA, eventInfo } from '../events'
import { forecastKey, scores } from '../data'
import { activePage, parseLocation, titleFor } from '../presentation'
import { preview } from '../preview'
import { pathFor } from '../paths'
import { App } from '../ui/App'
const finalPrizes = createServerOnlyFn(
  async (event: Tournament) => (await forecastFor(event)) ?? null,
)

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
    const snapshot = await context.queryClient
      .ensureQueryData(scores(deps.event))
      .catch(async (error) => {
        if (!(error instanceof ScoresUnavailable)) throw error
        if (error.status === 404) throw notFound()
        if (import.meta.env.SSR) {
          const { setResponseStatus } = await import('@tanstack/react-start/server')
          setResponseStatus(503)
        }
        return null
      })
    if (!snapshot) return null
    const { event } = snapshot
    const info = eventInfo(event)
    const tab = activePage(deps)
    const prizes = tab === 'Prizes' && (info.id === EU || info.id === NA) && deps.prizes !== 'draft'
    // Final Swiss standings are deterministic. Never simulate live rounds during SSR.
    if (
      import.meta.env.SSR &&
      prizes &&
      event.status === 'COMPLETED' &&
      event.rounds.some(
        (r) =>
          r.number === 12 && r.standings.length && ['FINALIZED', 'COMPLETED'].includes(r.status),
      )
    ) {
      await context.queryClient.prefetchQuery({
        queryKey: forecastKey(event, deps.scope),
        queryFn: () => finalPrizes(event),
      })
    }
    const title = titleFor(event, deps)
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
    const socialPath = pathFor({ ...deps, event: info.id, share: undefined })
    params.delete('share')
    params.set('v', card.tag)
    const image = origin + '/api/card?' + params
    const summary =
      tab === 'Legends' && !deps.legend && !deps.vs && !deps.player && !deps.match && !deps.scope
        ? eventLegendSummary(event)
        : prizes && !deps.player && !deps.match
          ? info.id === EU
            ? 'Best-Of Legend awards and final Swiss rankings.'
            : 'Prize results, cash payouts and Best-Of Legend awards.'
          : card.description
    const description = [
      info.name,
      info.city && !summary.includes(info.city) ? info.city : '',
      card.stale && 'Last saved results',
      summary,
    ]
      .filter(Boolean)
      .join(' · ')
    return {
      title: title + ' | Riftline',
      socialTitle: card.title,
      description,
      ...eventPage(info, deps, event),
      socialPath,
      image,
    }
  },
  head: ({ loaderData }) => pageHead(loaderData ?? undefined),
  errorComponent: Unavailable,
  component: Home,
})
function Unavailable() {
  return (
    <main className="empty">
      <h1>Event temporarily unavailable</h1>
      <p>We couldn’t load scores. Please try again later.</p>
      <a href="/events">Browse tournaments</a>
    </main>
  )
}
function Home() {
  const search = Route.useSearch()
  const go = Route.useNavigate()
  const data = Route.useLoaderData()
  if (!data) return <Unavailable />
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
