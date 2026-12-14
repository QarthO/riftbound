import { useSyncExternalStore } from 'react'
import { dayKey } from '../time'

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let zone: string | undefined
function current() {
  const tz = (zone ??= Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  return tz + '|' + dayKey(new Date().toISOString(), tz)
}
function tick() {
  zone = undefined
  for (const notify of listeners) notify()
}
function subscribe(notify: () => void) {
  listeners.add(notify)
  if (!timer) {
    timer = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
  }
  return () => {
    listeners.delete(notify)
    if (!listeners.size) {
      clearInterval(timer)
      timer = undefined
      window.removeEventListener('focus', tick)
    }
  }
}
export function useClock() {
  const [zone, today] = useSyncExternalStore(
    subscribe,
    current,
    () => 'UTC|' + new Date().toISOString().slice(0, 10),
  ).split('|')
  return { zone, today }
}
