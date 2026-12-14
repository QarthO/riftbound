import { context, trace, SpanKind, SpanStatusCode } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { TracerProvider, BatchSpanProcessor } from '@opentelemetry/sdk-trace'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT && process.env.OTEL_EXPORTER_OTLP_HEADERS) {
  try {
    const provider = new TracerProvider({
      resource: resourceFromAttributes({
        'service.name': process.env.OTEL_SERVICE_NAME || 'riftline',
      }),
      spanProcessors: [
        new BatchSpanProcessor({ exporter: new OTLPTraceExporter(), scheduledDelayMillis: 2000 }),
      ],
    })
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    trace.setGlobalTracerProvider(provider)
  } catch {
    console.warn('Trace exporter unavailable')
  }
}
const tracer = trace.getTracer('riftline')
export function traceRequest(request, next) {
  const path = new URL(request.url).pathname.replace(/\/$/, '') || '/'
  const route =
    /^\/(?:players|stats|events|worlds|api\/(?:players|stats|overview|events|leaders|scores))?$/.test(
      path,
    )
      ? path
      : path.startsWith('/events/')
        ? '/events/:event'
        : path.startsWith('/players/')
          ? '/players/:player'
          : null
  if (!route || request.method !== 'GET') return next()
  return tracer.startActiveSpan(
    'GET ' + route,
    { kind: SpanKind.SERVER, attributes: { 'http.route': route, 'http.request.method': 'GET' } },
    async (span) => {
      const start = performance.now()
      try {
        const response = await next()
        span.setAttribute('http.response.status_code', response.status)
        if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR })
        response.headers.append(
          'Server-Timing',
          'app;dur=' + (performance.now() - start).toFixed(1),
        )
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
