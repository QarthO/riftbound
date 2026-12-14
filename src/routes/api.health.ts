import { createFileRoute } from '@tanstack/react-router'
import { buildId } from '../updates'
import { checkMigration, readSnapshot } from '../server/store'
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { event, checkedAt, stale } = await readSnapshot()
          if (!stale) checkMigration()
          return Response.json(
            {
              build: buildId,
              status: stale ? 'cached' : 'ok',
              checkedAt,
              updatedAt: event.updatedAt,
              rounds: event.rounds.length,
              matches: event.matches.length,
            },
            { headers: { 'Cache-Control': 'no-store' } },
          )
        } catch {
          return Response.json({ status: 'warming' }, { status: 503 })
        }
      },
    },
  },
})
