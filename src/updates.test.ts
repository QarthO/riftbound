// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildId, restoreView, useUpdateState, watchUpdates } from './updates'

const fetchHealth = vi.fn()
const reload = vi.fn()
let stream: EventSource
let stop: () => void
function announce(data = 'new-build') {
  stream.dispatchEvent(new MessageEvent('build', { data }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    fetchHealth.mockImplementation(async () => Response.json({ build: 'new-build' })),
  )
  sessionStorage.clear()
  stream = new EventTarget() as EventSource
  stop = watchUpdates(stream, reload)
})
afterEach(() => {
  stop()
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

it('ignores score messages and the current build, and confirms the serving build before reloading', async () => {
  announce(buildId)
  stream.dispatchEvent(new MessageEvent('message', { data: 'score-change' }))
  await vi.advanceTimersByTimeAsync(5000)
  expect(fetchHealth).not.toHaveBeenCalled()
  fetchHealth.mockResolvedValueOnce(Response.json({ build: buildId }))
  announce()
  await vi.advanceTimersByTimeAsync(5000)
  expect(fetchHealth).toHaveBeenCalledWith(
    '/api/health',
    expect.objectContaining({ cache: 'no-store' }),
  )
  expect(reload).not.toHaveBeenCalled()
  announce()
  announce()
  await vi.advanceTimersByTimeAsync(70000)
  expect(reload).toHaveBeenCalledTimes(1)
})

it('falls back without a stream, tolerates outages and skips repeated attempts for cached HTML', async () => {
  stop()
  stop = watchUpdates(undefined, reload)
  fetchHealth
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  await vi.advanceTimersByTimeAsync(125000)
  expect(reload).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(60000)
  expect(reload).toHaveBeenCalledTimes(1)
  stop()
  stop = watchUpdates(undefined, reload)
  await vi.advanceTimersByTimeAsync(125000)
  expect(reload).toHaveBeenCalledTimes(1)
})

it('waits until a tab is visible and idle, then resumes its controls and scroll position once', async () => {
  const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  const page = renderHook(() => useUpdateState('search', ''))
  act(() => page.result.current[1]('Riven'))
  announce()
  await vi.advanceTimersByTimeAsync(5000)
  expect(fetchHealth).not.toHaveBeenCalled()
  visibility.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('input'))
  await vi.advanceTimersByTimeAsync(2000)
  expect(reload).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(4000)
  expect(reload).toHaveBeenCalledTimes(1)
  page.unmount()
  const fresh = renderHook(() => useUpdateState('search', ''))
  act(restoreView)
  await vi.advanceTimersByTimeAsync(100)
  expect(fresh.result.current[0]).toBe('Riven')
  expect(window.scrollTo).toHaveBeenCalledWith(0, window.scrollY)
  act(() => fresh.result.current[1]('Lux'))
  act(restoreView)
  expect(fresh.result.current[0]).toBe('Lux')
})

it('does not reload after cleanup even if a pending request succeeds', async () => {
  let finish!: (response: Response) => void
  fetchHealth.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      finish = resolve
    }),
  )
  announce()
  await vi.advanceTimersByTimeAsync(2000)
  expect(fetchHealth).toHaveBeenCalledTimes(1)
  stop()
  finish(Response.json({ build: 'new-build' }))
  await vi.advanceTimersByTimeAsync(70000)
  expect(reload).not.toHaveBeenCalled()
})
