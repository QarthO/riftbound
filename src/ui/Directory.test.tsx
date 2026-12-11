// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { indexEvent, type View } from '../presentation'
import { Directory } from './Directory'
import { MatchRow } from './Matches'

function view(): View {
  const standing = { points: 3, wins: 1, draws: 0, losses: 0, gw: 1, ogw: 0.33 }
  const match = { round: 2, a: 'a', scoreA: 2, scoreB: 0, games: [] }
  return {
    ...indexEvent({
      status: 'IN_PROGRESS',
      updatedAt: '2026-12-11T22:00:00Z',
      players: [
        { id: 'a', name: 'First', status: 'ACTIVE', legend: 'ogn-247', tag: 'NA1' },
        { id: 'b', name: 'Second', status: 'DROPPED', legend: 'rad-149', tag: 'NA2' },
        { id: 'c', name: 'Third', status: 'ACTIVE', legend: 'rad-149', tag: 'NA3' },
      ],
      rounds: [
        {
          number: 1,
          stage: 1,
          status: 'FINALIZED',
          duration: 60,
          startedAt: null,
          standings: [
            { ...standing, rank: 1, playerId: 'a', omw: 0.33 },
            { ...standing, rank: 2, playerId: 'b', omw: 0.67 },
          ],
        },
        {
          number: 2,
          stage: 1,
          status: 'IN_PROGRESS',
          duration: 60,
          startedAt: null,
          standings: [],
        },
      ],
      matches: [
        { ...match, id: 'match', b: 'b', result: 'a', table: 1 },
        { ...match, id: 'bye', a: 'c', b: null, result: 'bye', table: null },
      ],
    }),
    saved: new Set(),
    navigate: vi.fn(),
    openRound: vi.fn(),
    openMatch: vi.fn(),
    openPlayer: vi.fn(),
    toggle: vi.fn(),
  }
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('sorts published ranks, retains the headers on empty searches and separates pending results from byes', async () => {
  const user = userEvent.setup()
  const v = view()
  render(<Directory tab="Standings" v={v} />)
  expect(screen.getByText(/Round 2 standings pending/).textContent).toContain(
    '1 of 1 tables reported',
  )
  const header = screen.getByRole('columnheader', { name: 'OMW' })
  const sort = screen.getByRole('button', { name: 'OMW' })
  await user.click(sort)
  expect(header.getAttribute('aria-sort')).toBe('descending')
  expect(screen.getAllByRole('row')[1].textContent).toContain('Second')
  await user.click(sort)
  expect(screen.getAllByRole('row')[1].textContent).toContain('First')
  await user.type(screen.getByLabelText(/Search players/), 'absent')
  expect(screen.getAllByRole('row')).toHaveLength(1)
  expect(header.isConnected).toBe(true)
  await user.click(screen.getByText(/Clear filters/))
  expect(screen.getAllByRole('row')).toHaveLength(3)
  await user.click(screen.getByText(/View scores/))
  expect(v.navigate).toHaveBeenCalledWith('Matches')
})

it('combines searchable legend titles, status and player names and resets the menu search', async () => {
  const user = userEvent.setup()
  render(<Directory tab="Players" v={view()} />)
  await user.click(screen.getByTitle('All legends'))
  await user.type(await screen.findByLabelText('Search legends'), 'exile')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  await user.keyboard('{Enter}')
  expect(screen.queryByText('First')).toBeNull()
  expect(screen.getByText('Second')).toBeTruthy()
  await user.click(screen.getByTitle('All players'))
  await user.type(await screen.findByLabelText('Search player status'), 'act')
  await user.click(screen.getByRole('option', { name: 'Active' }))
  expect(screen.queryByText('Second')).toBeNull()
  expect(screen.getByText('Third')).toBeTruthy()
  const search = screen.getByLabelText(/Search players/)
  await user.type(search, 'first')
  expect(screen.getByText(/No players found/)).toBeTruthy()
  await user.clear(search)
  await user.click(screen.getByRole('combobox', { name: /legends · Riven/ }))
  expect(((await screen.findByLabelText('Search legends')) as HTMLInputElement).value).toBe('')
  await user.type(screen.getByLabelText('Search legends'), 'kaisa')
  await user.keyboard('{Enter}')
  expect(screen.getByText('First')).toBeTruthy()
  expect(screen.queryByText('Third')).toBeNull()
})

it('advances to newly published standings and still lets viewers select a previous round', async () => {
  const user = userEvent.setup()
  const v = view()
  const { rerender } = render(<Directory tab="Standings" v={v} />)
  const event = {
    ...v.event,
    rounds: v.event.rounds.map((r) =>
      r.number === 2 ? { ...r, status: 'FINALIZED', standings: v.event.rounds[0].standings } : r,
    ),
  }
  rerender(<Directory tab="Standings" v={{ ...v, ...indexEvent(event) }} />)
  expect(screen.queryByText(/standings pending/)).toBeNull()
  await user.click(screen.getByTitle('After round 2'))
  await user.type(await screen.findByLabelText('Search rounds'), '1')
  await user.keyboard('{Enter}')
  expect(v.openRound).toHaveBeenCalledWith(1)
})

it('labels both match opponents with published ranks and leaves an unranked bye alone', async () => {
  const v = view()
  const { rerender } = render(<MatchRow v={v} m={v.event.matches[0]} />)
  const first = screen.getByTitle('Rank #1 after round 1')
  expect(first.closest('button')?.textContent).toContain('First')
  expect(screen.getByTitle('Rank #2 after round 1').closest('button')?.textContent).toContain(
    'Second',
  )
  await userEvent.click(first)
  expect(v.openPlayer).toHaveBeenCalledWith('a')
  rerender(<MatchRow v={v} m={v.event.matches[1]} />)
  expect(screen.queryByText(/^#\d+$/)).toBeNull()
  expect(screen.getByText('No opponent')).toBeTruthy()
})
