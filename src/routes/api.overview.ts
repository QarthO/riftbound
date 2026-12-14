import { createFileRoute } from '@tanstack/react-router'
import { readOverview } from '../server/overview'
export const Route = createFileRoute('/api/overview')({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await readOverview(), {
          headers: {
            'Cache-Control': 'public, max-age=20, stale-while-revalidate=20',
          },
        }),
    },
  },
})
