import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { pageHead } from '../seo'
import { profilePage } from '../server/profile-index'
import { readDirectory } from '../server/store'
import { PageLinks, pageNumber } from '../ui/Browse'
import { Header, Footer } from '../ui/Header'
import { AppLink } from '../ui/AppLink'
import '../ui/players.css'

const browse = createServerFn({ method: 'GET' })
  .validator(pageNumber)
  .handler(async ({ data }) => profilePage(await readDirectory(), data))

const path = (page: number) => '/players/page/' + page
export const Route = createFileRoute('/players/page/$page')({
  loader: async ({ params }) => {
    const result = await browse({ data: params.page })
    if (!result) throw notFound()
    return result
  },
  head: ({ loaderData: data }) => {
    if (!data) return pageHead()
    const { first, last } = data.ranges[data.page - 1]
    return pageHead({
      path: path(data.page),
      parent: ['Players', '/players'],
      type: 'CollectionPage',
      title: `Riftbound players · ${first} – ${last} · Page ${data.page} | Riftline`,
      description: `Browse Riftbound tournament records for players from ${first} to ${last}. Page ${data.page} of ${data.count} in the alphabetical player directory.`,
    })
  },
  component: BrowsePlayers,
})

function BrowsePlayers() {
  const { page, count, items, ranges } = Route.useLoaderData()
  const go = Route.useNavigate()
  const navigation = <PageLinks base="players" page={page} count={count} />
  return (
    <>
      <Header current="players" go={(tour) => void go({ to: '/', search: { tour } })} />
      <main className="wrap playerIndex">
        <AppLink href="/players" className="raceLink">
          ← Search players
        </AppLink>
        <h1>Players A–Z</h1>
        {navigation}
        <details className="browseIndex">
          <summary>Jump to a name range</summary>
          <div className="browseGrid">
            {ranges.map(({ first, last }, i) => (
              <a key={i} href={path(i + 1)} aria-current={page === i + 1 ? 'page' : undefined}>
                {i + 1}. {first} – {last}
              </a>
            ))}
          </div>
        </details>
        <div className="sheet browseGrid">
          {items.map(({ id, name, tag }) => (
            <AppLink key={id} href={'/players/' + id}>
              {name}
              {tag && <small> #{tag}</small>}
            </AppLink>
          ))}
        </div>
        {navigation}
      </main>
      <Footer />
    </>
  )
}
