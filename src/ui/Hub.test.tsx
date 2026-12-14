// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { featured, NA, CN, WORLDS } from '../events'
import { listing, type Overview } from '../overview'
import { Dashboard } from './Hub'
import { Header } from './Header'

it('links the same event in the dashboard and header, with working Worlds progress and stat rotation', async () => {
  const q = new QueryClient()
  const queue = [listing(featured[CN], 0), listing(featured[WORLDS], 0)]
  const data: Overview = {
    day: 0,
    queue,
    recent: [],
    circuit: queue,
    qualifiers: [
      { event: NA, player: { id: 'a', legend: null, name: 'A', tag: '', status: 'ACTIVE' } },
    ],
    stats: {
      stale: false,
      events: 5,
      matches: 1200,
      facts: ['rad-149', 'ven-143', 'ven-155'].map((code) => ({
        code,
        wins: 72,
        matches: 115,
        entries: 18,
      })),
    },
  }
  q.setQueryData(['overview'], data)
  const result = render(
    <QueryClientProvider client={q}>
      <Header go={vi.fn()} />
      <Dashboard data={data} />
    </QueryClientProvider>,
  )
  expect(result.container.querySelectorAll('a[href="/events/guangzhou"]')).toHaveLength(2)
  expect(screen.queryByLabelText('Copy link')).toBeNull()
  expect(screen.getByRole('link', { name: /Road to Worlds/ }).getAttribute('href')).toBe('/worlds')
  expect(screen.getByRole('link', { name: /North America/ }).textContent).toContain('1/8')
  const first = () => result.container.querySelector('.spotStats a')?.getAttribute('href')
  expect(first()).toBe('/stats?legend=rad-149')
  await userEvent.click(screen.getByLabelText('Shuffle stats'))
  expect(first()).toBe('/stats?legend=ven-143')
  result.unmount()
})
it('uses the event name and shows confirmed live rounds separately from the queue', async () => {
  const { EventBoard } = await import('./EventBoard')
  const today = listing({ ...featured[CN], start: new Date().toISOString() }, 0)
  const live = {
    ...listing(featured[NA], 0),
    state: 'live' as const,
    round: 3,
    progress: { reported: 12, total: 15 },
  }
  const q = new QueryClient()
  q.setQueryData(['overview'], { queue: [live, today] })
  const result = render(
    <QueryClientProvider client={q}>
      <Header go={vi.fn()} />
      <EventBoard queue={[live, today]} />
    </QueryClientProvider>,
  )
  expect(result.container.querySelector('.jumpEvent span')?.textContent).toContain(live.name)
  expect(screen.getByRole('progressbar').getAttribute('value')).toBe('12')
  expect(screen.getByRole('link', { name: /R3/ }).getAttribute('href')).toContain('/matches')
  expect(screen.queryByText(today.name)).toBeNull()
  result.rerender(<EventBoard queue={[today]} />)
  expect(screen.getByText('Starting today')).toBeTruthy()
  expect(screen.getByText('RC')).toBeTruthy()
  expect(screen.queryByRole('progressbar')).toBeNull()
  result.unmount()
})

it('keeps live events to three slots and pages through the rest as the feed changes', async () => {
  const { EventBoard } = await import('./EventBoard')
  const events = Array.from({ length: 7 }, (_, i) => ({
    ...listing(featured[NA], 0),
    id: String(117670866933751100n + BigInt(i)),
    name: 'Shop ' + i,
    state: 'live' as const,
  }))
  const board = render(<EventBoard queue={events} />)
  expect(board.container.querySelectorAll('.eventBoard > a')).toHaveLength(3)
  await userEvent.click(screen.getByLabelText('Next events'))
  expect(screen.getByText('Shop 3')).toBeTruthy()
  await userEvent.click(screen.getByLabelText('Next events'))
  expect(screen.getByText('Shop 6')).toBeTruthy()
  board.rerender(<EventBoard queue={events.slice(0, 3)} />)
  expect(screen.getByText('Shop 0')).toBeTruthy()
  expect(screen.queryByLabelText('Next events')).toBeNull()
  board.unmount()
})

it('keeps independent pages for live and local starts, including more than seven events', async () => {
  const { EventBoard } = await import('./EventBoard')
  const starts = Array.from({ length: 10 }, (_, i) => ({
    ...listing(featured[NA], 0),
    name: 'Start ' + i,
    id: String(117670866933751200n + BigInt(i)),
    start: new Date().toISOString(),
    date: undefined,
  }))
  const live = starts
    .slice(0, 4)
    .map((t, i) => ({
      ...t,
      state: 'live' as const,
      name: 'Live ' + i,
      id: String(117670866933751300n + BigInt(i)),
    }))
  const next = listing({ ...featured[CN], start: '2099-01-02' }, 0)
  const board = render(<EventBoard queue={[...live, ...starts, next]} />)
  expect(screen.getByRole('button', { name: /Live now 4/ }).getAttribute('aria-pressed')).toBe(
    'true',
  )
  await userEvent.click(screen.getByLabelText('Next events'))
  expect(screen.getByText('Live 3')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: /Starting today 10/ }))
  expect(screen.getByText('Start 0')).toBeTruthy()
  await userEvent.click(screen.getByLabelText('Previous events'))
  expect(screen.getByText('Start 9')).toBeTruthy()
  expect(screen.queryByText(next.name)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Live now 4/ }))
  expect(screen.getByText('Live 3')).toBeTruthy()
  board.rerender(<EventBoard queue={[next]} />)
  expect(screen.getByText('Up next')).toBeTruthy()
  expect(screen.getByText(next.name)).toBeTruthy()
  board.unmount()
})
