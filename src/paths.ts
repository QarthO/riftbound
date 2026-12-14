import { NA, validId } from './events'
import { pages, type LocationState } from './presentation'

// One route owns the event shell, so navigating between tabs keeps its live subscription.
export function readPath(url: URL) {
  const path = url.pathname.replace(/\/$/, '')
  if (path === '/events' || path === '/worlds') {
    url.searchParams.set('tour', path.slice(1))
    url.pathname = '/'
  } else {
    const match = /^\/events\/([^/]+)(?:\/([a-z]+))?$/.exec(path)
    if (!match || !validId(match[1])) return url
    const page = pages.find((p) => p.toLowerCase() === match[2])
    if (match[2] && !page) return url
    url.searchParams.delete('tour')
    url.searchParams.set('event', match[1])
    if (page) url.searchParams.set('tab', page)
    url.pathname = '/'
  }
  return url
}
export function writePath(url: URL) {
  if (url.pathname !== '/') return url
  const q = url.searchParams
  const tour = q.get('tour'),
    id = q.get('event'),
    tab =
      q.has('prizes') && (!q.get('tab') || q.get('tab') === 'Standings') ? 'Prizes' : q.get('tab')
  if (tour === 'events' || tour === 'worlds') {
    url.pathname = '/' + tour
    for (const k of ['tour', 'event', 'tab']) q.delete(k)
  } else if (
    (id && validId(id)) ||
    pages.some((p) => p === tab) ||
    q.has('player') ||
    q.has('match')
  ) {
    url.pathname =
      '/events/' +
      (id && validId(id) ? id : NA) +
      (tab && pages.some((p) => p === tab) ? '/' + tab.toLowerCase() : '')
    q.delete('event')
    q.delete('tab')
  }
  return url
}
export const rewrite = {
  input: ({ url }: { url: URL }) => readPath(url),
  output: ({ url }: { url: URL }) => writePath(url),
}
export function pathFor(state: LocationState) {
  const url = new URL('https://riftbound.qdev.gg')
  for (const [k, v] of Object.entries(state)) if (v != null) url.searchParams.set(k, String(v))
  writePath(url)
  return url.pathname + url.search
}
