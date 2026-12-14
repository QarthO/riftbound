import { trace, SpanKind } from '@opentelemetry/api'
import { pages, metrics } from '../browser-timing'
const tracer = trace.getTracer('riftline.browser')
const duration = (n: unknown) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 60000
let reset = 0,
  remaining = 0

// Best effort, bounded independently of the application's request spans.
export async function browserTiming(request: Request) {
  const headers = request.headers
  const site = headers.get('sec-fetch-site')
  if (site ? site !== 'same-origin' : headers.get('origin') !== new URL(request.url).origin)
    return new Response(null, { status: 403 })
  if (
    headers.get('content-type') !== 'application/json' ||
    !headers.get('content-length') ||
    Number(headers.get('content-length')) > 1024
  )
    return new Response(null, { status: 413 })
  const now = Date.now()
  if (now >= reset) {
    remaining = 100
    reset = now + 1000
  }
  if (--remaining < 0) return new Response(null, { status: 429 })
  const batch: unknown = await request.json().catch(() => null)
  if (
    !Array.isArray(batch) ||
    batch.length > 12 ||
    !batch.every(
      (row) =>
        Array.isArray(row) &&
        row.length >= 3 &&
        row.length <= 4 &&
        metrics.includes(row[0]) &&
        pages.includes(row[1]) &&
        duration(row[2]) &&
        (row.length === 3 || duration(row[3])),
    )
  )
    return new Response(null, { status: 400 })
  for (const [metric, page, ms, app] of batch) {
    tracer
      .startSpan('browser.' + metric, {
        kind: SpanKind.CLIENT,
        startTime: now - ms,
        attributes: {
          'page.route': page,
          'browser.duration_ms': ms,
          'server.duration_ms': app,
        },
      })
      .end(now)
  }
  return new Response(null, { status: 204 })
}
