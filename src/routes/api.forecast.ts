import { EU, NA } from '../events'
import { createFileRoute } from '@tanstack/react-router'
import { forecastFor } from '../server/forecast'
import { indexEvent, parseLocation } from '../presentation'
import { withHistory } from '../server/store'

export const Route = createFileRoute('/api/forecast')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { event, samples } = await withHistory(
            new URL(request.url).searchParams.get('event') === EU ? EU : NA,
          )
          const { scope } = parseLocation(Object.fromEntries(new URL(request.url).searchParams))
          const forecast = await forecastFor(
            event,
            event.status === 'COMPLETED'
              ? undefined
              : indexEvent(event, samples, scope).legends(13),
          )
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
