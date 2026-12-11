import { createFileRoute } from '@tanstack/react-router'
import { readSnapshot, refreshSnapshot } from '../server/store'
export const Route = createFileRoute('/api/scores')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const data = await (new URL(request.url).searchParams.has('refresh')
            ? refreshSnapshot()
            : readSnapshot())
          const tag = '"' + data.checkedAt + '-' + Number(data.stale) + '"'
          const headers = { 'Cache-Control': 'private, no-cache', ETag: tag }
          if (request.headers.get('If-None-Match') === tag)
            return new Response(null, { status: 304, headers })
          return Response.json(data, { headers })
        } catch {
          return Response.json({ error: 'No scores available' }, { status: 503 })
        }
      },
    },
  },
})
