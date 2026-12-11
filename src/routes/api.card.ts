import { createFileRoute } from '@tanstack/react-router'
import { card } from '../server/card'
export const Route = createFileRoute('/api/card')({
  server: { handlers: { GET: ({ request }) => card(new URL(request.url)) } },
})
