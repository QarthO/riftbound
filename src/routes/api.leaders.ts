import { createFileRoute } from '@tanstack/react-router'
import { statsSearch } from '../stats'
import { readLeaders } from '../server/store'
export const Route = createFileRoute('/api/leaders')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const where = statsSearch(Object.fromEntries(new URL(request.url).searchParams))
        return Response.json(await readLeaders(where), {
          headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=60' },
        })
      },
    },
  },
})
