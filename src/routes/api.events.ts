import { trackedPage } from '../server/overview'
import { createFileRoute } from '@tanstack/react-router'
import { searchEvents } from '../server/riot'
export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const params = new URL(request.url).searchParams
          const page = await (!params.has('lat') && !params.has('lng')
            ? trackedPage(params)
            : searchEvents(params))
          return Response.json(page, {
            headers: { 'Cache-Control': page.stale ? 'public,max-age=30' : 'public,max-age=120' },
          })
        } catch {
          return Response.json({ error: 'Search unavailable' }, { status: 503 })
        }
      },
    },
  },
})
