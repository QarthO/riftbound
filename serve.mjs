import { traceRequest } from './telemetry.mjs'
import { serve } from 'srvx/node'
import { staticMiddleware } from 'srvx/static'
import app from './dist/server/server.js'
import { fileURLToPath } from 'node:url'
const server = serve({
  ...app,
  hostname: '0.0.0.0',
  port: Number(process.env.PORT || 3000),
  middleware: [
    async (request, next) => {
      const path = new URL(request.url).pathname
      const response = await next()
      if (response.headers.get('Content-Type')?.startsWith('text/html'))
        response.headers.set('Cache-Control', 'no-store')
      if (response.ok && /^\/(assets|art)\//.test(path))
        response.headers.set(
          'Cache-Control',
          path.startsWith('/assets/')
            ? 'public,max-age=31536000,immutable'
            : 'public,max-age=86400',
        )
      response.headers.set('X-Content-Type-Options', 'nosniff')
      response.headers.set('Referrer-Policy', 'no-referrer')
      return response
    },
    staticMiddleware({ dir: fileURLToPath(new URL('./dist/client', import.meta.url)) }),
    traceRequest,
    ...(app.middleware ?? []),
  ],
})
await server.ready()
void app
  .fetch(new Request('http://localhost/api/health'))
  .catch(() => console.warn('Waiting for scores'))
