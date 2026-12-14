import { createFileRoute } from '@tanstack/react-router'
import { buildId } from '../updates'
import { readSnapshot } from '../server/store'
export const Route = createFileRoute('/api/stream')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const encoder = new TextEncoder()
        let cleanup = () => {}
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode('event: build\ndata: ' + buildId + '\n\n'))
            let previous = '',
              ticks = 0,
              done = false
            async function ping() {
              try {
                const { checkedAt, stale } = await readSnapshot(
                  new URL(request.url).searchParams.get('event') ?? undefined,
                )
                if (done) return
                const next = checkedAt + '|' + Number(stale)
                if (previous !== next) controller.enqueue(encoder.encode('data: ' + next + '\n\n'))
                else if (++ticks % 5 === 0) controller.enqueue(encoder.encode(': keep-alive\n\n'))
                previous = next
              } catch {
                if (!done) {
                  cleanup()
                  controller.close()
                }
              }
            }
            const timer = setInterval(ping, 3000)
            cleanup = () => {
              done = true
              clearInterval(timer)
              request.signal.removeEventListener('abort', cleanup)
            }
            request.signal.addEventListener('abort', cleanup, { once: true })
            void ping()
          },
          cancel() {
            cleanup()
          },
        })
        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no',
          },
        })
      },
    },
  },
})
