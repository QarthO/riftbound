import { context, trace, SpanKind, SpanStatusCode, isSpanContextValid } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { TracerProvider, BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { AsyncLocalStorage } from 'node:async_hooks'

// Retain only the fixed operation names for the current HTTP request. The
// browser can inspect these timings even during an exporter outage.
const measurements = new AsyncLocalStorage()
class RequestTimings extends NoopSpanProcessor {
  onEnd(span) {
    if (span.instrumentationScope.name !== 'riftline.data') return
    const [s, ns] = span.duration
    measurements.getStore()?.push(span.name + ';dur=' + (s * 1000 + ns / 1e6).toFixed(1))
  }
}
// Avoid logging exporter errors verbatim. They can include request headers.
class TraceExporter extends OTLPTraceExporter {
  nextWarning = 0
  export(spans, done) {
    super.export(spans, (result) => {
      if (result.code !== 0 && Date.now() >= this.nextWarning) {
        this.nextWarning = Date.now() + 60000
        console.warn('Trace delivery failed', Number(result.error?.code) || 'transport')
      }
      done(result)
    })
  }
}
const processors = [new RequestTimings()]
if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT && process.env.OTEL_EXPORTER_OTLP_HEADERS) {
  try {
    const exporter = new TraceExporter()
    processors.push(new BatchSpanProcessor({ exporter, scheduledDelayMillis: 2000 }))
  } catch {
    console.warn('Trace exporter unavailable')
  }
}
const provider = new TracerProvider({
  resource: resourceFromAttributes({ 'service.name': process.env.OTEL_SERVICE_NAME || 'riftline' }),
  spanProcessors: processors,
})
context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
trace.setGlobalTracerProvider(provider)
const tracer = trace.getTracer('riftline')
export function traceRequest(request, next) {
  const path = new URL(request.url).pathname.replace(/\/$/, '') || '/'
  const route =
    /^\/(?:players|stats|events|worlds|api\/(?:players|stats|overview|events|leaders|scores|forecast|card))?$/.test(
      path,
    )
      ? path
      : path.startsWith('/events/')
        ? '/events/:event'
        : path.startsWith('/players/')
          ? '/players/:player'
          : path.startsWith('/api/players/')
            ? '/api/players/:player'
            : null
  if (!route || request.method !== 'GET') return next()
  return tracer.startActiveSpan(
    'GET ' + route,
    { kind: SpanKind.SERVER, attributes: { 'http.route': route, 'http.request.method': 'GET' } },
    async (span) => {
      const start = performance.now()
      const timings = []
      try {
        const response = await measurements.run(timings, next)
        span.setAttribute('http.response.status_code', response.status)
        if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR })
        timings.unshift('app;dur=' + (performance.now() - start).toFixed(1))
        response.headers.append('Server-Timing', timings.join(', '))
        if (isSpanContextValid(span.spanContext()))
          response.headers.set('X-Trace-Id', span.spanContext().traceId)
        return response
      } catch (error) {
        span.setStatus({ code: SpanStatusCode.ERROR })
        throw error
      } finally {
        span.end()
      }
    },
  )
}
