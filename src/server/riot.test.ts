import { test, expect, vi, afterEach } from 'vitest'
import { searchEvents, userAgent, takeRequest } from './riot'
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
test('concurrent city queries share one request, identify Riftline and fall back to saved results during a shared cooldown', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const get = vi.fn(
    async (_url: unknown, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          data: {
            competeTournamentSearch: {
              edges: [],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        }),
      ),
  )
  vi.stubGlobal('fetch', get)
  const params = new URLSearchParams('lat=36.17&lng=-115.14&from=2026-12-14')
  const pages = await Promise.all(Array.from({ length: 80 }, () => searchEvents(params)))
  expect(get).toHaveBeenCalledTimes(1)
  expect(new Headers(get.mock.calls[0][1]?.headers).get('user-agent')).toBe(userAgent)
  expect(userAgent).toContain('Riftline/')
  expect(pages[0]).toEqual({ items: [], next: null })
  vi.setSystemTime(Date.now() + 601000)
  get.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'retry-after': '600' } }))
  expect((await searchEvents(params)).stale).toBe(true)
  expect(await takeRequest(false)).toBe(false)
  expect(get).toHaveBeenCalledTimes(2)
  vi.setSystemTime(Date.now() + 600001)
  expect(await takeRequest(false)).toBe(true)
  vi.setSystemTime(Date.now() + 61000)
  for (let second = 0; second < 6; second++) {
    for (let i = 0; i < 5; i++) expect(await takeRequest(true)).toBe(true)
    expect(await takeRequest(true)).toBe(false)
    vi.setSystemTime(Date.now() + 1001)
  }
  expect(await takeRequest(true)).toBe(false)
  for (let i = 0; i < 18; i++) {
    if (i % 8 === 0) vi.setSystemTime(Date.now() + 1001)
    expect(await takeRequest(false)).toBe(true)
  }
  expect(await takeRequest(false)).toBe(false)
})
