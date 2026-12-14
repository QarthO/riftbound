import type { AnyRouter } from '@tanstack/react-router'

// Keep dimensions bounded on both sides. Raw paths, query strings, player and
// tournament IDs are never part of a report.
export const pages = [
  'home',
  'about',
  'privacy',
  'terms',
  'events',
  'players',
  'profile',
  'worlds',
  'stats',
  'standings',
  'matches',
  'schedule',
  'bracket',
  'legends',
  'prizes',
  'following',
  'match',
  'player',
  'roster',
] as const
const apis = [
  'scores',
  'players',
  'events',
  'overview',
  'leaders',
  'forecast',
  'stats',
  'profile',
] as const
export const metrics = ['ttfb', 'fcp', 'lcp', 'load', 'route', ...apis.map((name) => 'api.' + name)]
type Page = (typeof pages)[number]
type Metric = [string, Page, number, number?]
export function pageFor(url: URL): Page {
  const [, root, id, tab] = url.pathname.split('/')
  if (id === 'page' && (root === 'events' || root === 'players')) return root
  if (root === 'players') return id ? 'profile' : 'players'
  if (root === 'events' && id) {
    if (url.searchParams.has('match')) return 'match'
    if (url.searchParams.has('player')) return 'player'
    if (tab === 'players') return 'roster'
    return pages.find((p) => p === tab) ?? 'standings'
  }
  return pages.find((p) => p === root) ?? 'home'
}
export function observeBrowser(router: AnyRouter) {
  if (typeof PerformanceObserver === 'undefined' || !navigator.sendBeacon) return
  const initial = pageFor(new URL(location.href))
  let current = initial
  const pending: Metric[] = []
  let timer: number | undefined
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!pending.length) return
    const body = JSON.stringify(pending.splice(0))
    navigator.sendBeacon('/api/performance', new Blob([body], { type: 'application/json' }))
  }
  function report(name: string, page: Page, duration: number, server?: number) {
    if (duration <= 0 || duration > 60000) return
    const metric: Metric = [name, page, Math.round(duration)]
    if (server != null) metric.push(Math.round(server))
    pending.push(metric)
    if (pending.length >= 12) flush()
    else timer ??= window.setTimeout(flush, 1500)
  }
  function observe(type: string, read: (entry: PerformanceEntry) => void) {
    if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return
    new PerformanceObserver((list) => list.getEntries().forEach(read)).observe({
      type,
      buffered: true,
    })
  }
  // Chromium can deliver the same navigation twice, initially buffered
  // and again once the load handler finishes.
  let sentTtfb = false,
    sentLoad = false
  observe('navigation', (entry) => {
    const nav = entry as PerformanceNavigationTiming
    if (!sentTtfb && nav.responseStart) {
      sentTtfb = true
      report(
        'ttfb',
        initial,
        nav.responseStart,
        nav.serverTiming?.find((t) => t.name === 'app')?.duration,
      )
    }
    if (!sentLoad && nav.loadEventEnd) {
      sentLoad = true
      report('load', initial, nav.loadEventEnd)
    }
  })
  observe('paint', (entry) => {
    if (entry.name === 'first-contentful-paint') report('fcp', initial, entry.startTime)
  })
  let lcp = 0
  observe('largest-contentful-paint', (entry) => {
    lcp = entry.startTime
  })
  function finishPaint() {
    if (lcp) report('lcp', initial, lcp)
    lcp = 0
  }
  window.addEventListener('pointerdown', finishPaint, { once: true, capture: true })
  window.addEventListener('keydown', finishPaint, { once: true, capture: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finishPaint()
      flush()
    }
  })
  observe('resource', (entry) => {
    if (!entry.name.startsWith(location.origin + '/api/')) return
    const path = new URL(entry.name).pathname
    const api =
      path.startsWith('/api/players/') && path.length > 13 ? 'profile' : path.split('/')[2]
    if (!apis.some((name) => name === api)) return
    const timing = entry as PerformanceResourceTiming
    report(
      'api.' + api,
      current,
      entry.duration,
      timing.serverTiming?.find((t) => t.name === 'app')?.duration,
    )
  })
  let start: number | undefined
  router.subscribe('onBeforeNavigate', ({ toLocation }) => {
    start = performance.now()
    current = pageFor(new URL(toLocation.publicHref, location.origin))
  })
  router.subscribe('onRendered', () => {
    if (start == null) return
    const begin = start
    start = undefined
    const page = (current = pageFor(new URL(location.href)))
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!document.hidden) report('route', page, performance.now() - begin)
      }),
    )
  })
}
