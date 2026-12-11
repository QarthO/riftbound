// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Bracket } from './Bracket'
import type { Round, Tournament } from '../model'

afterEach(cleanup)

const players = Array.from({ length: 8 }, (_, i) => ({
  id: String(i + 1),
  name: 'Player ' + (i + 1),
  legend: null,
  tag: '',
  status: 'ACTIVE',
}))
function bracket(number: number, status: string, matches: Tournament['matches'] = []) {
  const round: Round = {
    number,
    status,
    stage: 2,
    startedAt: null,
    duration: 60,
    standings: players.map((p, i) => ({
      rank: i + 1,
      playerId: p.id,
      points: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      omw: 0,
      gw: 0,
      ogw: 0,
    })),
  }
  return (
    <Bracket
      event={{ players, matches, rounds: [round], updatedAt: '', status: 'IN_PROGRESS' }}
      openPlayer={vi.fn()}
      openMatch={vi.fn()}
      openRound={vi.fn()}
    />
  )
}

it('keeps projected seeds opt-in until Swiss standings are final', async () => {
  const { rerender } = render(bracket(11, 'FINALIZED'))
  const toggle = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Show current top 8' })
  expect(toggle.checked).toBe(false)
  expect(screen.getAllByText(/^Seed \d$/)).toHaveLength(8)
  rerender(bracket(12, 'IN_PROGRESS'))
  expect(toggle.checked).toBe(false)
  rerender(bracket(12, 'FINALIZED'))
  expect(toggle.checked).toBe(true)
  expect(screen.getAllByText(/^Player \d$/)).toHaveLength(8)
})

it('allows a manual preview and always shows official pairings once published', async () => {
  const { rerender } = render(bracket(7, 'FINALIZED'))
  const toggle = screen.getByRole('checkbox')
  await userEvent.click(toggle)
  expect(screen.getAllByText(/^Player \d$/)).toHaveLength(8)
  await userEvent.click(toggle)
  expect(screen.queryByText('Player 1')).toBeNull()
  rerender(
    bracket(12, 'FINALIZED', [
      {
        id: 'qf1',
        round: 13,
        table: 1,
        a: '1',
        b: '8',
        scoreA: 0,
        scoreB: 0,
        result: null,
        games: [],
      },
    ]),
  )
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.getByRole('button', { name: 'Open QF 1, Player 1 vs Player 8' })).toBeTruthy()
})
