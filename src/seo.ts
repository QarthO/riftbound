import { EU, NA, featured, type EventInfo } from './events'
import { activePage, type LocationState } from './presentation'
import { pathFor } from './paths'
import { legendStats, played, rankLegends, rateLabel } from './legend-stats'
import { legendName } from './legends'
import type { Tournament, Venue } from './model'
import { origin } from './site'

type Page = {
  path: string
  title: string
  description: string
  socialTitle?: string
  socialPath?: string
  image?: string
  noindex?: boolean
  type?: 'CollectionPage' | 'ProfilePage' | 'AboutPage' | 'WebPage'
  parent?: [string, string]
  player?: string
  event?: EventInfo
  venue?: Venue
}

export function eventLegendSummary(event: Tournament) {
  const book = legendStats(event, new Map(event.players.map((p) => [p.id, p])))
  const leaders = rankLegends(book)
    .filter((row) => played(row))
    .slice(0, 3)
  if (!leaders.length)
    return event.status === 'UNSTARTED'
      ? 'No results yet. The same-set preview uses previous tournaments.'
      : 'No Legend results have been published for this tournament.'
  return [
    book.fieldSize + ' entries',
    book.reported + (book.reported === 1 ? ' match' : ' matches'),
    ...leaders.map((row) => legendName(row.code) + ' ' + rateLabel(row)),
  ].join(' · ')
}

function emptyTab(event: Tournament, tab: ReturnType<typeof activePage>) {
  switch (tab) {
    case 'Matches':
      return !event.matches.length
    case 'Bracket':
      return !event.rounds.some((r) => r.stage === 3)
    case 'Players':
      return !event.players.length
    case 'Schedule':
      return event.info?.id !== NA && !event.rounds.length
    case 'Legends':
      return !event.matches.length || !event.players.some((p) => p.legend)
    default:
      return false
  }
}

export function eventPage(info: EventInfo, where: LocationState, event?: Tournament) {
  const tab = activePage(where)
  const root = '/events/' + info.id
  const prizes = tab === 'Prizes' && (info.id === EU || info.id === NA)
  const base = tab === 'Standings' || (tab === 'Prizes' && !prizes)
  const path = base
    ? root
    : pathFor({
        event: info.id,
        tab,
        prizes: prizes && where.prizes === 'draft' ? 'draft' : undefined,
      })
  const noindex =
    (!featured[info.id] && !info.listed) || tab === 'Following' || (!!event && emptyTab(event, tab))
  return {
    path,
    noindex,
    event: info,
    // The draft view hides the tournament header and its address.
    venue: prizes && where.prizes === 'draft' ? undefined : event?.venue,
    parent: (base ? ['Events', '/events'] : [info.name, root]) as [string, string],
  }
}

export function pageHead(page?: Page) {
  if (!page) return { meta: [{ name: 'robots', content: 'noindex' }] }
  const { path, title, description, parent, player, event, venue, noindex } = page
  const url = origin + path
  const image = page.image ?? origin + '/api/card?overview=home'
  const social = page.socialTitle ?? title
  const site = origin + '/#website'
  const name = title.replace(/ \| Riftline$/, '')
  const crumbs = [['Riftline', '/'], ...(parent ? [parent] : []), [name, path]]
  const graph = [
    { '@type': 'WebSite', '@id': site, url: origin + '/', name: 'Riftline', inLanguage: 'en' },
    {
      '@type': page.type ?? 'WebPage',
      '@id': url + '#page',
      url,
      name,
      description,
      isPartOf: { '@id': site },
      inLanguage: 'en',
      ...(player ? { mainEntity: { '@type': 'Person', name: player, url } } : {}),
      ...(event
        ? {
            about: {
              '@type': 'Event',
              '@id': origin + '/events/' + event.id + '#event',
              name: event.name,
              startDate: event.start,
              location: venue
                ? {
                    '@type': 'Place',
                    address: { '@type': 'PostalAddress', ...venue.address },
                    geo: venue.geo && { '@type': 'GeoCoordinates', ...venue.geo },
                  }
                : event.city
                  ? { '@type': 'Place', name: event.city }
                  : undefined,
              url: origin + '/events/' + event.id,
            },
          }
        : {}),
    },
    ...(path === '/'
      ? []
      : [
          {
            '@type': 'BreadcrumbList',
            itemListElement: crumbs.map(([label, href], i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: label,
              item: origin + href,
            })),
          },
        ]),
  ]
  return {
    links: [{ rel: 'canonical', href: url }],
    meta: [
      { title },
      { name: 'description', content: description },
      {
        name: 'robots',
        content: noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large',
      },
      { property: 'og:site_name', content: 'Riftline' },
      { property: 'og:type', content: player ? 'profile' : 'website' },
      { property: 'og:title', content: social },
      { property: 'og:description', content: description },
      { property: 'og:url', content: page.socialPath ? origin + page.socialPath : url },
      { property: 'og:image', content: image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '480' },
      { property: 'og:image:type', content: 'image/jpeg' },
      {
        property: 'og:image:alt',
        content: page.image ? social + ' · ' + description : 'Riftline tournament overview',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: social },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
      { name: 'twitter:image:alt', content: page.image ? social : 'Riftline tournament overview' },
      ...(noindex
        ? []
        : [{ 'script:ld+json': { '@context': 'https://schema.org', '@graph': graph } }]),
    ],
  }
}
