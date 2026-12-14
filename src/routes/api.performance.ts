import { createFileRoute } from '@tanstack/react-router'
import { browserTiming } from '../server/browser-timing'

export const Route = createFileRoute('/api/performance')({
  server: { handlers: { POST: ({ request }) => browserTiming(request) } },
})
