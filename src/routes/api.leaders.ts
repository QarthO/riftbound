import { validZone } from '../time'
import { createFileRoute } from '@tanstack/react-router'
import { statsSearch } from '../stats'
import { readLeaders } from '../server/store'
export const Route = createFileRoute('/api/leaders')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams
        const where = statsSearch(Object.fromEntries(params))
        return Response.json(
          await readLeaders(where, params.get('all') === '1', validZone(params.get('tz'))),
          {
            headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=60' },
          },
        )
      },
    },
  },
})
