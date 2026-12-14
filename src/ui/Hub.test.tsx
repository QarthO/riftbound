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
