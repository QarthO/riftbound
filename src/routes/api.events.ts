import { createFileRoute } from '@tanstack/react-router'
import { searchEvents } from '../server/riot'
export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          return Response.json(await searchEvents(new URL(request.url).searchParams), {
            headers: { 'Cache-Control': 'public,max-age=120' },
          })
        } catch {
          return Response.json({ error: 'Search unavailable' }, { status: 503 })
        }
      },
    },
  },
})
