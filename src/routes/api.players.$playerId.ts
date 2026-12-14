import { createFileRoute } from '@tanstack/react-router'
import { readCareer } from '../server/store'
export const Route = createFileRoute('/api/players/$playerId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const profile = await readCareer(params.playerId)
        return Response.json(profile, {
          status: profile ? 200 : 404,
          headers: {
            'Cache-Control': profile ? 'public, max-age=30, stale-while-revalidate=30' : 'no-store',
          },
        })
      },
    },
  },
})
