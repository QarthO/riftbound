import { trace, SpanStatusCode } from '@opentelemetry/api'
const tracer = trace.getTracer('riftline.data')
export function timed<T>(name: string, load: () => T | Promise<T>): Promise<T> {
  return tracer.startActiveSpan(name, async (span) => {
    try {
      return await load()
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR })
      throw error
    } finally {
      span.end()
    }
  })
}
