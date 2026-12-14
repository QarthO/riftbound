import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { pageHead } from '../seo'
import { trackedPage, trackedPageSize } from '../server/overview'
import { PageLinks, pageNumber } from '../ui/Browse'
import { Header, Footer } from '../ui/Header'
import { AppLink } from '../ui/AppLink'
import { displayDate } from '../events'

const browse = createServerFn({ method: 'GET' })
  .validator(pageNumber)
  .handler(async ({ data: page }) => {
    const { items, count } = await trackedPage(
      new URLSearchParams({ after: String((page - 1) * trackedPageSize) }),
    )
    return {
      page,
      count,
      items: items.map((t) => ({
        href: t.id.startsWith('uvs-') ? t.url : '/events/' + t.id,
        name: t.name,
        detail: [t.city, displayDate(t)].filter(Boolean).join(' · '),
      })),
    }
  })

export const Route = createFileRoute('/events/page/$page')({
  loader: async ({ params }) => {
    const data = await browse({ data: params.page })
    if (!data.items.length) throw notFound()
    return data
  },
  head: ({ loaderData: data }) =>
    data
      ? pageHead({
          path: '/events/page/' + data.page,
          parent: ['Events', '/events'],
          type: 'CollectionPage',
          title: `Riftbound tournament calendar · Page ${data.page} | Riftline`,
          description: `Browse tracked Riftbound tournaments by date, starting with ${data.items[0].name}. Page ${data.page} of ${data.count}.`,
        })
      : pageHead(),
  component: BrowseEvents,
})

function BrowseEvents() {
  const { page, count, items } = Route.useLoaderData()
  const go = Route.useNavigate()
  const navigation = <PageLinks base="events" page={page} count={count} />
  return (
    <>
      <Header current="events" go={(tour) => void go({ to: '/', search: { tour } })} />
      <main className="wrap">
        <AppLink href="/events" className="raceLink">
          ← Find tournaments
        </AppLink>
        <h1>Tracked events</h1>
        {navigation}
        <div className="sheet browseGrid">
          {items.map((item) => (
            <AppLink key={item.href} href={item.href}>
              {item.name}
              <br />
              <small>{item.detail}</small>
            </AppLink>
          ))}
        </div>
        {navigation}
      </main>
      <Footer />
    </>
  )
}
