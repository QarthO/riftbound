import { createFileRoute } from '@tanstack/react-router'
import { forecastFor } from '../server/forecast'
import { readSnapshot } from '../server/store'

export const Route = createFileRoute('/api/forecast')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { event } = await readSnapshot()
          const forecast = await forecastFor(event)
          return Response.json(
            { updatedAt: event.updatedAt, forecast: forecast ?? null },
            { headers: { 'Cache-Control': 'private, no-cache' } },
          )
        } catch {
          return Response.json({ error: 'Projections unavailable' }, { status: 503 })
        }
      },
    },
  },
})
