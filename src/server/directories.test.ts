import { it, expect } from 'vitest'
import { featured, NA, CN } from '../events'
import type { PlayerFeed } from '../players'
import { directoryPage, directoryReader } from './directory'
import { cityPage, eventFilter } from './finder'
import { packStats, unpackStats } from '../stats'

it('filters the complete roster before paging and retains older Riot IDs', () => {
  const rows = Array.from({ length: 95 }, (_, i) => ({
    id: 'id' + i,
    name: 'Player ' + i,
    tag: 'NA',
    legend: 'rad-149',
    paired: true,
    wins: 95 - i,
    losses: 1,
    draws: 0,
  }))
  const feed: PlayerFeed = {
    events: [
      { info: featured[NA], rows: [{ ...rows[94], name: 'Renée', tag: 'NA2' }] },
      { info: featured[CN], rows },
    ],
    stale: false,
    revision: 'test',
  }
  const get = (params: string) => directoryPage(feed, new URLSearchParams(params))
  expect(get('').items).toHaveLength(40)
  expect(get('offset=80').items).toHaveLength(15)
  expect(get('event=guangzhou&q=player94').items[0].id).toBe('id94')
  expect(get('q=renee%23na2').items[0].name).toBe('Player 94')
  expect(get('q=id94').items).toHaveLength(1)
  expect(get('legend=ogn-247').total).toBe(0)
  expect(get('event=guangzhou&sort=wins&asc=1').items[0].id).toBe('id94')
  expect(get('event=guangzhou').items[0].id).toBe('id0')
})
it('finds a match beyond the first locator page while sharing the unfiltered upstream cache', async () => {
  const calls: string[] = []
  const page = await cityPage(
    new URLSearchParams('q=china+rc'),
    new AbortController().signal,
    async (params) => {
      calls.push(String(params))
      return params.has('after')
        ? { items: [featured[CN]], next: null }
        : { items: [featured[NA]], next: 'cursor' }
    },
  )
  expect(page.items.map((t) => t.id)).toEqual([CN])
  expect(calls).toEqual(['', 'after=cursor'])
  expect(eventFilter(new URLSearchParams('q=RC+vegas'))(featured[NA])).toBe(true)
})
it('round trips opponent records including double losses', () => {
  const tally = { wins: 3, draws: 1, losses: 2, doubleLosses: 1 }
  const feed = {
    stale: false,
    revision: '1',
    events: [
      {
        info: featured[NA],
        field: 8,
        matches: 6,
        rows: [
          { code: 'a', ...tally, entries: 3, opponents: [['b', tally] as [string, typeof tally]] },
        ],
      },
    ],
  }
  expect(unpackStats(JSON.parse(JSON.stringify(packStats(feed))))).toEqual(feed)
})

it('shares a slow refresh and swaps the old index for the new revision', async () => {
  const first = { events: [], revision: 'one', stale: false }
  const second = { ...first, revision: 'two' }
  let calls = 0
  let resolve!: (value: PlayerFeed) => void
  const reload = new Promise<PlayerFeed>((done) => {
    resolve = done
  })
  const read = directoryReader(() => (++calls === 1 ? Promise.resolve(first) : reload))
  const params = new URLSearchParams()
  expect(await read(params)).toMatchObject({ revision: 'one', refreshing: false })
  const during = await Promise.all([read(params), read(params)])
  expect(calls).toBe(2)
  expect(during.map((page) => [page.revision, page.refreshing])).toEqual([
    ['one', true],
    ['one', true],
  ])
  resolve(second)
  expect(await read(params)).toMatchObject({ revision: 'two', refreshing: false })
})

it('queries the preceding UTC day for cities east of UTC and filters local starts', async () => {
  const params = new URLSearchParams('from=2026-12-15&tz=Asia%2FShanghai')
  const page = await cityPage(params, new AbortController().signal, async (cursor) => {
    expect(cursor.get('from')).toBe('2026-12-14')
    expect(cursor.has('tz')).toBe(false)
    return {
      items: ['2026-12-14T15:59:00Z', '2026-12-14T16:00:00Z'].map((start) => ({
        ...featured[NA],
        start,
      })),
      next: null,
      stale: false,
    }
  })
  expect(page.items.map((t) => t.start)).toEqual(['2026-12-14T16:00:00Z'])
  expect(
    eventFilter(new URLSearchParams('from=2026-12-15&tz=America%2FNew_York'))({
      ...featured[NA],
      start: '2026-12-15T02:00:00Z',
    }),
  ).toBe(false)
})

it('paginates every public paired ID once, breaking name ties by ID and preferring the latest name', async () => {
  const { profilePage } = await import('./profile-index')
  const rows = Array.from({ length: 201 }, (_, i) => ({
    id: 'id' + String(i).padStart(3, '0'),
    name: 'Same',
    tag: '',
    legend: null,
    paired: true,
    wins: 0,
    losses: 0,
    draws: 0,
  }))
  const feed: PlayerFeed = {
    revision: '1',
    stale: false,
    events: [
      { info: featured[CN], rows: [{ ...rows[200], name: 'A newer name' }] },
      {
        info: featured[NA],
        rows: [
          ...rows.slice().reverse(),
          { ...rows[0], id: 'waiting', paired: false },
          { ...rows[0], id: 'bad/id' },
        ],
      },
    ],
  }
  const pages = [1, 2, 3].map((page) => profilePage(feed, page)!)
  expect(pages[0].ranges).toHaveLength(3)
  expect(pages.map((p) => p.items.length)).toEqual([100, 100, 1])
  expect(pages.flatMap((p) => p.items.map((item) => item.id))).toEqual([
    'id200',
    ...rows.slice(0, 200).map((r) => r.id),
  ])
  for (const invalid of [0, 1.5, 4, NaN]) expect(profilePage(feed, invalid)).toBeNull()
})
