import { useEffect, useState } from 'react'

// Injected once per Vite build, shared by the server and client bundles.
export const buildId: string = import.meta.env.VITE_RIFTLINE_BUILD || 'development'

const transferKey = 'riftline.update.v1'
const controls = new Map<string, { value: unknown; restore: (value: unknown) => void }>()

// Only persist the currently mounted controls, and only during a deployment.
export function useUpdateState<T>(key: string, initial: T) {
  const [value, set] = useState(initial)
  useEffect(() => {
    controls.set(key, { value, restore: (saved) => set(saved as T) })
    return () => {
      controls.delete(key)
    }
  }, [key, value])
  return [value, set] as const
}

function saveView() {
  const table = document.querySelector('.board')
  const dialog = document.querySelector('dialog')
  const state = {
    href: location.href,
    values: Object.fromEntries(Array.from(controls, ([key, c]) => [key, c.value])),
    y: window.scrollY,
    x: table?.scrollLeft,
    detail: dialog?.scrollTop,
  }
  try {
    sessionStorage.setItem(transferKey, JSON.stringify(state))
  } catch {
    // A private tab may disallow storage. The URL still preserves the open view.
  }
}

export function restoreView() {
  try {
    const raw = sessionStorage.getItem(transferKey)
    if (!raw) return
    sessionStorage.removeItem(transferKey)
    const state = JSON.parse(raw)
    if (state.href !== location.href) return
    for (const [key, value] of Object.entries(state.values)) controls.get(key)?.restore(value)
    // Let React render expanded lists and the router finish scroll restoration first.
    requestAnimationFrame(() => {
      window.scrollTo(0, state.y)
      const table = document.querySelector('.board')
      const dialog = document.querySelector('dialog')
      if (table) table.scrollLeft = state.x ?? 0
      if (dialog) dialog.scrollTop = state.detail ?? 0
    })
  } catch {
    // Missing or unreadable state should never prevent the app from opening.
  }
}

function claimReload(target: string) {
  const key = 'riftline.reload'
  const now = Date.now()
  try {
    const last = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (last && (now - last.at < 60_000 || (last.from === buildId && last.target === target)))
      return false
    sessionStorage.setItem(key, JSON.stringify({ from: buildId, target, at: now }))
  } catch {
    if (now - (history.state?.riftlineReload ?? 0) < 60_000) return false
    history.replaceState({ ...history.state, riftlineReload: now }, '')
  }
  return true
}

export function watchUpdates(stream?: EventSource, reload = () => location.reload()) {
  let pending: number | undefined
  let checking = false
  let stopped = false
  let lastActivity = 0

  function activity() {
    lastActivity = Date.now()
  }
  function schedule() {
    if (stopped || document.hidden || pending !== undefined || checking) return
    // Stagger reconnections after Kiln switches traffic.
    pending = window.setTimeout(check, 1500 + Math.random() * 2500)
  }
  function announced(event: MessageEvent) {
    if (event.data !== buildId) schedule()
  }
  function busy() {
    return Date.now() - lastActivity < 3000 || document.querySelector('.filterMenu, .drawerPanel')
  }
  async function check() {
    pending = undefined
    if (stopped || document.hidden || navigator.onLine === false) return
    if (busy()) {
      pending = window.setTimeout(check, 3500)
      return
    }
    checking = true
    try {
      const response = await fetch('/api/health', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) return
      const { build } = await response.json()
      if (stopped || document.hidden || !build || typeof build !== 'string' || build === buildId)
        return
      if (busy()) {
        pending = window.setTimeout(check, 3500)
        return
      }
      // Limit retries even when two versions alternate or a proxy serves old HTML.
      if (!claimReload(build)) return
      saveView()
      stopped = true
      reload()
    } catch {
      // Keep the working page on network failures and try again on the next check.
    } finally {
      checking = false
    }
  }

  stream?.addEventListener('build', announced)
  document.addEventListener('visibilitychange', schedule)
  window.addEventListener('online', schedule)
  window.addEventListener('pageshow', schedule)
  const events = ['keydown', 'pointerdown', 'input', 'scroll']
  for (const event of events) window.addEventListener(event, activity, true)
  const fallback = window.setInterval(schedule, 60_000)
  return () => {
    stopped = true
    window.clearInterval(fallback)
    window.clearTimeout(pending)
    stream?.removeEventListener('build', announced)
    document.removeEventListener('visibilitychange', schedule)
    window.removeEventListener('online', schedule)
    window.removeEventListener('pageshow', schedule)
    for (const event of events) window.removeEventListener(event, activity, true)
  }
}
