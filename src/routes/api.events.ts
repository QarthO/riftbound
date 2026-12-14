import { createFileRoute } from '@tanstack/react-router'
import { searchEvents } from '../server/riot'
export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const page = await searchEvents(new URL(request.url).searchParams)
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
