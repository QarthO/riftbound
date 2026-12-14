import { createFileRoute } from '@tanstack/react-router'
import { ScoresUnavailable } from '../model'
import { revision } from '../preview'
import { withHistory } from '../server/store'
export const Route = createFileRoute('/api/scores')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const params = new URL(request.url).searchParams
          if (params.has('refresh'))
            return Response.json({ error: 'Manual refresh is disabled' }, { status: 403 })
          const data = await withHistory(params.get('event') ?? undefined)
          const tag = '"' + data.event.info?.id + '-' + data.checkedAt + '-' + revision(data) + '"'
          const headers = { 'Cache-Control': 'private, no-cache', ETag: tag }
          if (request.headers.get('If-None-Match') === tag)
            return new Response(null, { status: 304, headers })
          return Response.json(data, { headers })
        } catch (error) {
          const status = error instanceof ScoresUnavailable ? error.status : 503
          return Response.json(
            { error: status === 404 ? 'Event not found' : 'No scores available' },
            { status },
          )
        }
      },
    },
  },
})
