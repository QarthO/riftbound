import { createFileRoute } from '@tanstack/react-router'
import { readStats } from '../server/store'
export const Route = createFileRoute('/api/stats')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const data = await readStats()
        const tag = '"stats-' + data.revision + '-' + Number(data.stale) + '"'
        const headers = {
          'Cache-Control': 'public, max-age=60, stale-while-revalidate=60',
          ETag: tag,
        }
        if (request.headers.get('if-none-match') === tag)
          return new Response(null, { status: 304, headers })
        return Response.json(data, { headers })
      },
    },
  },
})
