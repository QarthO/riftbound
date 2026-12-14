import { publicRedirect } from './src/paths.ts'
import { traceRequest } from './telemetry.mjs'
import { serve } from 'srvx/node'
import { staticMiddleware } from 'srvx/static'
import app from './dist/server/server.js'
import { fileURLToPath } from 'node:url'
// Warm the shared query caches and lazy SSR chunks in the replacement
// container while Kiln is still routing visitors to the old one. Never let
// a slow upstream prevent the existing health check from taking over.
async function warm(path) {
  const request = new Request('http://localhost' + path, {
    headers: { accept: path.startsWith('/api/') ? 'application/json' : 'text/html' },
  })
  const response = await app.fetch(request)
  await response.arrayBuffer()
}
async function prepare() {
  await warm('/api/health').catch(() => undefined)
  await Promise.allSettled(['/events', '/players', '/stats'].map(warm))
}
await Promise.race([prepare(), new Promise((resolve) => setTimeout(resolve, 12000).unref())])

const server = serve({
  ...app,
  hostname: '0.0.0.0',
  port: Number(process.env.PORT || 3000),
  middleware: [
    async (request, next) => {
      const url = new URL(request.url)
      const redirect = publicRedirect(url, request.method)
      if (redirect) return redirect
      const path = url.pathname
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
      if (response.status >= 400 || (path.startsWith('/api/') && path !== '/api/card'))
        response.headers.set('X-Robots-Tag', 'noindex')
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
