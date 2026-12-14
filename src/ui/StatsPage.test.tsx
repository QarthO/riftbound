// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { countLabel, recordLabel } from './legend-numbers'
import { StatsPage } from './StatsPage'
import { eventStats, type StatsSearch } from '../stats'
import { topPlayers, playerEvent } from '../players'
import { unpackSample } from '../history'
import { featured, EU, NA } from '../events'

const feed = {
  revision: 'test',
  stale: false,
  events: [EU, NA].map((id, i) =>
    eventStats({
      info: featured[id],
      end: featured[id].start,
      players: [
        ['a', 'A', 'rad-149'],
        ['b', 'B', 'ogn-247'],
      ],
      pairs: [
        [1, 0, 1, i ? 'a' : 'b', '1', 0, 0],
        [2, 0, 1, 'a', '2', 0, 0],
      ],
    })!,
  ),
}
function TestPage({
  events = feed.events,
  initial = {},
}: {
  events?: typeof feed.events
  initial?: StatsSearch
}) {
  const [where, change] = useState<StatsSearch>(initial)
  const leaders = {
    rows: topPlayers(
      [
        playerEvent(
          unpackSample({
            info: featured[NA],
            end: '',
            players: [
              ['a', 'Alice', 'rad-149'],
              ['b', 'Bob', 'ogn-247'],
            ],
            pairs: [[1, 0, 1, 'b', '1', 0, 0]],
          }),
        ),
      ],
      where.legend ?? 'rad-149',
    ),
    stale: false,
  }
  return (
    <StatsPage
      leaders={leaders}
      feed={{ ...feed, events }}
      where={where}
      change={change}
      go={vi.fn()}
      failed={false}
    />
  )
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
it('searches and sorts published matchups, then returns to the same filtered list', async () => {
  const event = eventStats({
    info: featured[NA],
    end: featured[NA].start,
    players: [
      ['a', 'A', 'rad-149'],
      ['b', 'B', 'ogn-247'],
      ['c', 'C', 'sfd-185'],
    ],
    pairs: [
      [1, 0, 1, 'a', '1', 0, 0],
      [2, 0, 1, 'b', '2', 0, 0],
      [3, 0, 2, 'a', '3', 0, 0],
    ],
  })!
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TestPage events={[event]} initial={{ legend: 'rad-149' }} />
    </QueryClientProvider>,
  )
  const detail = within(screen.getByRole('region', { name: 'Legend history' }))
  expect(detail.queryByLabelText('Search opponents')).toBeNull()
  expect(detail.queryByText('All opponents')).toBeNull()
  const tab = detail.getByRole('button', { name: 'Matchups' })
  await user.click(tab)
  const table = within(detail.getByRole('table', { name: 'Legend matchups' }))
  const first = () => table.getAllByRole('row')[1].textContent
  expect(first()).toContain('Kai')
  const rate = table.getByRole('button', { name: 'Win rate' })
  await user.click(rate)
  expect(first()).toContain('Draven')
  await user.click(rate)
  expect(first()).toContain('Kai')
  await user.click(table.getByRole('button', { name: 'Opponent' }))
  expect(first()).toContain('Draven')
  await user.type(detail.getByLabelText('Search opponents'), 'executioner')
  expect(table.getAllByRole('row')).toHaveLength(2)
  await user.click(table.getByRole('button', { name: /against Draven/ }))
  expect(tab.getAttribute('aria-pressed')).toBe('true')
  expect(detail.getByText(/vs Draven/)).toBeTruthy()
  await user.click(detail.getByRole('button', { name: 'All matchups' }))
  expect(detail.getByDisplayValue('executioner')).toBeTruthy()
  expect(detail.getByRole('columnheader', { name: 'Opponent' }).getAttribute('aria-sort')).toBe(
    'ascending',
  )
})
it('searches immediately, switches Legends, drills into a matchup and filters its event history', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TestPage />
    </QueryClientProvider>,
  )
  await user.click(screen.getByLabelText('Card pool · All sets'))
  const setSearch = await screen.findByLabelText('Search Card pool')
  await user.type(setSearch, '5')
  expect(screen.queryByRole('option', { name: 'All sets' })).toBeNull()
  expect(screen.getByRole('option', { name: 'Radiance Set 5' })).toBeTruthy()
  await user.clear(setSearch)
  await user.type(setSearch, 'set 5')
  await user.click(await screen.findByRole('option', { name: 'Radiance Set 5' }))
  expect(screen.getByLabelText('Card pool · Radiance Set 5')).toBeTruthy()
  const table = within(screen.getByRole('table'))
  expect(table.getAllByRole('row')[1].textContent).toContain('Riven')
  await user.type(screen.getByLabelText('Search Legends'), 'daughter')
  expect(table.getAllByRole('row')).toHaveLength(2)
  await user.click(table.getByRole('button', { name: /View history for Kai/ }))
  const detail = within(screen.getByRole('region', { name: 'Legend history' }))
  expect(detail.getByRole('link', { name: /Bob/ }).getAttribute('href')).toBe('/players/b')
  expect(detail.getByText('1–3–0')).toBeTruthy()
  await user.click(detail.getByRole('button', { name: 'Field share' }))
  expect(detail.getAllByText('1 of 2 entries')).toHaveLength(2)
  await user.click(detail.getByRole('button', { name: 'Matchups' }))
  await user.click(detail.getByRole('button', { name: /Riven/ }))
  const link = detail.getByRole('link', { name: /European Regional/ })
  expect(link.textContent).toContain('Radiance Set 5')
  expect(link.getAttribute('href')).toBe(
    '/events/stuttgart/legends?scope=event&legend=ogn-247&vs=rad-149',
  )
  await user.click(detail.getByRole('button', { name: 'Swap Legends' }))
  expect(detail.getByText('3–1–0')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'From Any date' }))
  await user.click(await screen.findByRole('button', { name: 'Today' }))
  expect(screen.getByTitle('Reset filters').hasAttribute('disabled')).toBe(false)
  await user.click(screen.getByTitle('Reset filters'))
  await user.click(screen.getByRole('button', { name: 'Filter stats' }))
  const filters = within(await screen.findByRole('dialog', { name: 'Filters' }))
  await user.click(filters.getByRole('button', { name: 'From Any date' }))
  const calendar = within(await screen.findByRole('dialog', { name: 'From date' }))
  await user.click(calendar.getByRole('button', { name: 'Today' }))
  await user.click(await filters.findByRole('button', { name: 'Show stats' }))
  expect(screen.getByLabelText('Filter stats').getAttribute('data-active')).toBe('true')
})

it('shortens only five-digit or larger counts, preserving exact values on hover', () => {
  render(
    <>
      <div>{countLabel(9999)}</div>
      <div>{countLabel(10000)}</div>
      <div>{countLabel(15199)}</div>
      <div>{recordLabel({ wins: 15249, losses: 9999, draws: 302, doubleLosses: 0 })}</div>
    </>,
  )
  expect(screen.getByText('9999')).toBeTruthy()
  expect(screen.getByTitle('10000').textContent).toBe('10k')
  expect(screen.getByTitle('15199').textContent).toBe('15.2k')
  expect(screen.getByTitle('15249–9999–302').textContent).toBe('15.2k–9999–302')
})
