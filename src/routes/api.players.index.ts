import { createFileRoute } from '@tanstack/react-router'
import { readDirectory } from '../server/store'
export const Route = createFileRoute('/api/players/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const data = await readDirectory()
        const headers = {
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=30',
          ETag: '"players-' + data.revision + '-' + Number(data.stale) + '"',
        }
        if (request.headers.get('if-none-match') === headers.ETag)
          return new Response(null, { status: 304, headers })
        return Response.json(data, { headers })
      },
    },
  },
})
