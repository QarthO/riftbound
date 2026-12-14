// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { indexEvent, type View } from '../presentation'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Detail } from './Detail'
import { Directory } from './Directory'
import { PrizeRace } from './PrizeRace'
import { MatchRow } from './Matches'
import { Scope } from './Scope'
import { riotId } from './Tour'
import { sample } from '../history'
import { listing } from '../overview'
import { featured, EU, NA } from '../events'
import { Legends } from './Legends'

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
    compare: vi.fn(),
    openRound: vi.fn(),
    openMatch: vi.fn(),
    openPlayer: vi.fn(),
    toggle: vi.fn(),
  }
}

beforeEach(() => {
  // jsdom does not implement the native dialog lifecycle.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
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

function playing() {
  const v = view()
  const match = v.event.matches[0]
  match.result = null
  match.games = ['a']
  match.scoreA = 1
  v.event.players[1].status = 'ACTIVE'
  return v
}

it('opens the live table from either card and removes the action when the result arrives', async () => {
  const v = playing()
  const { rerender } = render(<Directory tab="Players" v={v} />)
  expect(screen.getAllByRole('button', { name: /View current match/ })).toHaveLength(2)
  const second = screen.getByRole('button', { name: /View current match for Second/ })
  expect(second.textContent).toContain('0–1')
  expect(second.textContent).toContain('Table 1 vs First')
  await userEvent.click(second)
  expect(v.openMatch).toHaveBeenCalledWith('match')
  const final = view()
  rerender(<Directory tab="Players" v={final} />)
  expect(screen.queryByText('View current match')).toBeNull()
  expect(screen.getByText('Win')).toBeTruthy()
  const paired = playing()
  paired.event.rounds[1].status = 'READY'
  rerender(<Directory tab="Players" v={paired} />)
  expect(screen.queryByText('View current match')).toBeNull()
})

it('features the live opponent once on the profile with working match, player and round links', async () => {
  const v = playing()
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Detail where={{ player: 'a' }} v={v} close={vi.fn()} />
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('Second'))
  await userEvent.click(screen.getByText('R2 · Table 1'))
  await userEvent.click(screen.getByText('View current match'))
  expect(v.openPlayer).toHaveBeenCalledWith('b')
  expect(v.openRound).toHaveBeenCalledWith(2)
  expect(v.openMatch).toHaveBeenCalledWith('match')
})

function rankedView(): View {
  const v = view()
  const [a, b] = v.event.rounds[0].standings
  const round = v.event.rounds[0]
  const pair = v.event.matches[0]
  const event = {
    ...v.event,
    rounds: [
      {
        ...round,
        standings: [
          { ...a, rank: 39 },
          { ...b, rank: 3 },
        ],
      },
      {
        ...round,
        number: 2,
        standings: [
          { ...b, rank: 3 },
          { ...a, rank: 15 },
        ],
      },
      {
        ...round,
        number: 3,
        standings: [
          { ...a, rank: 53 },
          { ...b, rank: 1 },
          { ...a, playerId: 'c', rank: 2 },
        ],
      },
      { ...round, number: 4, status: 'IN_PROGRESS', standings: [] },
    ],
    matches: [1, 2, 3, 4].map((round) => ({ ...pair, id: 'm' + round, round })),
  }
  return { ...v, ...indexEvent(event) }
}

it('sorts by signed movement and compares the selected round to its immediate predecessor', async () => {
  const v = rankedView()
  const { rerender } = render(<Directory v={v} tab="Standings" />)
  expect(screen.getByLabelText('Down 38 places from #15 to #53')).toBeTruthy()
  expect(screen.getByLabelText('Up 2 places from #3 to #1')).toBeTruthy()
  expect(screen.getByTitle('No previous rank').closest('tr')?.textContent).toContain('Third')
  const sort = screen.getByRole('button', { name: 'Change' })
  await userEvent.click(sort)
  expect(screen.getAllByRole('row')[1].textContent).toContain('Second')
  await userEvent.click(sort)
  expect(screen.getAllByRole('row')[1].textContent).toContain('First')
  expect(screen.getAllByRole('row')[3].textContent).toContain('Third')
  rerender(<Directory v={v} tab="Standings" round={2} />)
  expect(screen.getByLabelText('Up 24 places from #39 to #15')).toBeTruthy()
  expect(screen.getByLabelText('Unchanged at #3')).toBeTruthy()
  await userEvent.type(screen.getByLabelText(/Search players/), 'First')
  expect(screen.getByLabelText('Up 24 places from #39 to #15')).toBeTruthy()
  rerender(<Directory v={v} tab="Standings" round={1} />)
  expect(screen.getByTitle('No previous rank')).toBeTruthy()
})

it('shows each post-match rank, keeping missing standings distinct from unchanged ranks', () => {
  const v = rankedView()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Detail v={v} where={{ player: 'a' }} close={vi.fn()} />
    </QueryClientProvider>,
  )
  const rows = Array.from(document.querySelectorAll('.history'))
  expect(rows[0].textContent).toContain('Rank pending')
  expect(rows[1].querySelector('.afterMatchRank')?.textContent).toContain('#53')
  expect(rows[1].querySelector('.rankChange')?.getAttribute('aria-label')).toBe(
    'Down 38 places from #15 to #53',
  )
  expect(rows[2].querySelector('.rankChange')?.getAttribute('aria-label')).toBe(
    'Up 24 places from #39 to #15',
  )
  expect(rows[3].querySelector('.afterMatchRank')?.textContent).toBe('#39')
})

it('shows a double loss as a loss for each player without declaring a winner or draw', () => {
  const v = view()
  const m = v.event.matches[0]
  m.result = 'double-loss'
  m.games = ['double-loss', 'double-loss', 'double-loss']
  m.scoreA = 0
  const { rerender } = render(<Directory v={v} tab="Players" />)
  expect(screen.getAllByText('Loss')).toHaveLength(2)
  rerender(<MatchRow v={v} m={m} />)
  expect(screen.getByText('Double loss')).toBeTruthy()
  expect(document.querySelector('.winner')).toBeNull()
  rerender(
    <QueryClientProvider client={new QueryClient()}>
      <Detail v={v} where={{ match: m.id }} close={vi.fn()} />
    </QueryClientProvider>,
  )
  expect(screen.getAllByText('Double loss')).toHaveLength(4)
  expect(screen.queryByText('Draw')).toBeNull()
})

it('opens with the win-rate leaders and keeps their live stats until a new visit or a shared pair', async () => {
  const v = view()
  const { rerender, unmount } = render(<Legends v={v} where={{}} />)
  const first = () => screen.getByRole('combobox', { name: /first legend ·/ }).getAttribute('title')
  const second = () => screen.getByRole('combobox', { name: /opponent ·/ }).getAttribute('title')
  expect([first(), second()]).toEqual(["Kai'Sa", 'Riven'])
  await userEvent.click(screen.getByRole('button', { name: 'Players' }))
  expect([first(), second()]).toEqual(["Kai'Sa", 'Riven'])
  const updated = {
    ...v,
    ...indexEvent({
      ...v.event,
      matches: [{ ...v.event.matches[0], result: 'b' }, v.event.matches[1]],
    }),
  }
  rerender(<Legends v={updated} where={{}} />)
  expect([first(), second()]).toEqual(["Kai'Sa", 'Riven'])
  expect(document.querySelector('.compareLines')?.textContent).toContain('0–1–0W–L–D1–0–0')
  rerender(<Legends v={updated} where={{ legend: 'rad-149', vs: 'ogn-247' }} />)
  expect([first(), second()]).toEqual(['Riven', "Kai'Sa"])
  unmount()
  render(<Legends v={updated} where={{}} />)
  expect([first(), second()]).toEqual(['Riven', "Kai'Sa"])
})

it('sorts legend rankings, changes opponents and opens a past meeting', async () => {
  const v = view()
  const user = userEvent.setup()
  render(<Legends v={v} where={{ legend: 'ogn-247', vs: 'rad-149' }} />)
  const header = screen.getByRole('columnheader', { name: 'Win rate' })
  expect(header.getAttribute('aria-sort')).toBe('descending')
  expect(screen.getAllByRole('row')[1].textContent).toContain("Kai'Sa")
  await user.click(screen.getByRole('button', { name: 'Win rate' }))
  expect(header.getAttribute('aria-sort')).toBe('ascending')
  expect(screen.getAllByRole('row')[1].textContent).toContain('Riven')
  await user.click(screen.getByRole('button', { name: 'Players' }))
  expect(screen.getAllByRole('row')[1].textContent).toContain('Riven')
  await user.click(screen.getByLabelText('Swap legends'))
  expect(v.compare).toHaveBeenCalledWith('rad-149', 'ogn-247')
  await user.click(screen.getByRole('combobox', { name: /opponent ·/ }))
  await user.type(await screen.findByLabelText('Search opponent'), 'daughter')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  await user.keyboard('{Enter}')
  expect(v.compare).toHaveBeenCalledTimes(2)
  await user.click(screen.getByText(/Head-to-head matches/))
  await user.click(screen.getByTitle('Table 1'))
  expect(v.openMatch).toHaveBeenCalledWith('match')
  await user.type(screen.getByLabelText('Search legends'), 'exile')
  expect(screen.getAllByRole('row')).toHaveLength(2)
})
it('displays complementary pre-round odds on live rows and opens the same legend pair from details', async () => {
  const v = playing()
  const m = v.event.matches[0]
  v.event.matches.push({ ...m, id: 'previous', round: 1, result: 'a' })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MatchRow v={v} m={m} />
      <Detail v={v} where={{ match: m.id }} close={vi.fn()} />
    </QueryClientProvider>,
  )
  expect(screen.getByText('· 55%')).toBeTruthy()
  expect(screen.getByText('· 45%')).toBeTruthy()
  expect(screen.getByText('55%')).toBeTruthy()
  expect(screen.getByText(/1 decisive meeting · Small sample/)).toBeTruthy()
  await userEvent.click(screen.getByText('How it works'))
  expect(screen.queryByText('Pre-match legend odds')).toBeNull()
  expect(screen.getByText(/Only earlier rounds/)).toBeTruthy()
  await userEvent.click(screen.getByText('Back to odds'))
  expect(screen.getByText('Pre-match legend odds')).toBeTruthy()
  await userEvent.click(screen.getByText('Compare legends'))
  expect(v.compare).toHaveBeenCalledWith('ogn-247', 'rad-149')
})

it('keeps both schedules, records, follow actions, game winners and the round in a single scoreboard', async () => {
  const v = view()
  const m = v.event.matches[0]
  m.games = ['a', 'b', 'a']
  m.scoreB = 1
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Detail v={v} where={{ match: m.id }} close={vi.fn()} />
    </QueryClientProvider>,
  )
  const first = screen.getByRole('button', { name: 'First won · View player schedule' })
  expect(first.textContent).toContain('#1 · 1–0–0')
  await user.click(first)
  expect(v.openPlayer).toHaveBeenLastCalledWith('a')
  await user.click(screen.getByRole('button', { name: 'Second · View player schedule' }))
  expect(v.openPlayer).toHaveBeenLastCalledWith('b')
  expect(screen.getAllByRole('button', { name: /Game [1-3] · .* won/ })).toHaveLength(3)
  await user.click(screen.getByRole('button', { name: 'Game 3 · First won' }))
  expect(v.openPlayer).toHaveBeenLastCalledWith('a')
  await user.click(screen.getByLabelText('Follow Second'))
  expect(v.toggle).toHaveBeenCalledWith('b')
  await user.click(screen.getByRole('button', { name: /Round 2 · Table 1/ }))
  expect(v.openRound).toHaveBeenCalledWith(2)
})

function cutView(finalized = true): View {
  const v = view()
  const round = v.event.rounds[0]
  const [a, b] = round.standings
  const standings = [
    { ...a, points: 12, wins: 4, losses: 2, draws: 0 },
    { ...b, points: 11, wins: 3, losses: 1, draws: 2 },
    { ...b, playerId: 'c', rank: 3, points: 9, wins: 3, losses: 3, draws: 0 },
  ]
  return {
    ...v,
    ...indexEvent({
      ...v.event,
      players: [...v.event.players, { ...v.event.players[1], name: 'Unranked drop', id: 'd' }],
      rounds: [
        round,
        { ...round, number: 6, status: finalized ? 'FINALIZED' : 'IN_PROGRESS', standings },
      ],
    }),
  }
}

it('applies the 12-point cut only to finalized Day 1 standings and keeps earlier rounds intact', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Directory tab="Standings" v={cutView(false)} />)
  expect(screen.queryByText('Eliminated')).toBeNull()
  const v = cutView()
  rerender(<Directory tab="Standings" v={v} />)
  expect(screen.getByText('Day 2').closest('tr')?.textContent).toContain('4–2–0')
  expect(screen.getAllByText('Eliminated').map((x) => x.closest('td')?.textContent)).toEqual([
    '3–1–2Eliminated',
    '3–3–0Eliminated',
  ])
  await user.click(screen.getByRole('button', { name: '2 eliminated' }))
  expect(screen.queryByText('First')).toBeNull()
  expect(screen.getByText('Second')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '1 advanced' }))
  expect(screen.getByText('First')).toBeTruthy()
  expect(screen.queryByText('Second')).toBeNull()
  rerender(<Directory tab="Standings" v={v} round={1} />)
  expect(screen.queryByText('Day 2')).toBeNull()
  expect(screen.queryByText('Eliminated')).toBeNull()
  expect(screen.getByText('Second')).toBeTruthy()
})

it('filters all players below the cut as eliminated and leaves unranked drops separate', async () => {
  const user = userEvent.setup()
  const v = cutView()
  render(<Directory tab="Players" v={v} />)
  expect(screen.getByText('1 active')).toBeTruthy()
  expect(screen.getAllByText('Eliminated')).toHaveLength(2)
  expect(screen.getByText('dropped').closest('article')?.textContent).toContain('Unranked drop')
  await user.click(screen.getByTitle('All players'))
  await user.click(await screen.findByRole('option', { name: 'Eliminated' }))
  expect(screen.queryByText('First')).toBeNull()
  expect(screen.getByText('Second')).toBeTruthy()
  expect(screen.getByText('Third')).toBeTruthy()
  expect(screen.queryByText('Unranked drop')).toBeNull()
})

it('uses the Day 1 cut when Day 2 publishes a new board with reset points', () => {
  const v = cutView()
  const six = v.event.rounds[1]
  const seven = {
    ...six,
    number: 7,
    stage: 2 as const,
    standings: [{ ...six.standings[0], points: 0 }],
  }
  const next = { ...v, ...indexEvent({ ...v.event, rounds: [...v.event.rounds, seven] }) }
  const { rerender } = render(<Directory v={next} tab="Standings" />)
  expect(screen.getByText('Day 2')).toBeTruthy()
  expect(screen.queryByText('Eliminated')).toBeNull()
  rerender(<Directory v={next} tab="Players" />)
  expect(screen.getAllByText('Eliminated')).toHaveLength(2)
})

it('shows the opponent’s latest rank and cut result beside their name in historical matches', async () => {
  const v = cutView()
  const [one, six] = v.event.rounds
  const match = { ...v.event.matches[0], round: 1 }
  const seven = {
    ...six,
    number: 7,
    stage: 2 as const,
    standings: [{ ...six.standings[0], rank: 9 }],
  }
  const latest = {
    ...v,
    ...indexEvent({ ...v.event, rounds: [one, six, seven], matches: [match] }),
  }
  const profile = (id: string) => (
    <QueryClientProvider client={new QueryClient()}>
      <Detail v={latest} where={{ player: id }} close={vi.fn()} />
    </QueryClientProvider>
  )
  const { rerender } = render(profile('a'))
  const opponent = screen.getByText('Second').closest('button')!
  expect(opponent.textContent).toContain('#2Second')
  expect(opponent.textContent).toContain('Eliminated')
  expect(screen.getByTitle('Rank #2 after round 6')).toBeTruthy()
  expect(document.querySelector('.afterMatchRank')?.textContent).toBe('#1')
  await userEvent.click(opponent)
  expect(v.openPlayer).toHaveBeenCalledWith('b')
  rerender(profile('b'))
  expect(screen.getByText('First').closest('button')?.textContent).toContain('#9First')
  expect(screen.getByText('Day 2')).toBeTruthy()
  expect(screen.getByTitle('Rank #9 after round 7')).toBeTruthy()
  expect(document.querySelector('.afterMatchRank')?.textContent).toBe('#2')
})

it('keeps the tiebreaker sort when extra stats are collapsed in the mobile drawer', async () => {
  const user = userEvent.setup()
  render(<Directory tab="Standings" v={view()} />)
  await user.click(screen.getByRole('button', { name: 'Filters and sorting' }))
  const toggle = await screen.findByRole('checkbox', { name: 'Show tiebreakers' })
  await user.click(toggle)
  expect(document.querySelector('.showTies')).toBeTruthy()
  const sort = screen.getByRole('combobox', { name: /Sort standings/ })
  await user.click(sort)
  await user.click(await screen.findByRole('option', { name: 'OMW ↓' }))
  await user.click(toggle)
  expect(sort.getAttribute('title')).toBe('OMW ↓')
  expect(document.querySelector('tbody tr')?.textContent).toContain('Second')
  await user.click(sort)
  await user.click(await screen.findByRole('option', { name: 'Change ↑' }))
  await user.click(screen.getByRole('button', { name: 'Show 2 players' }))
  expect(document.querySelector('th[data-stat="Change"]')?.getAttribute('aria-sort')).toBe(
    'ascending',
  )
})

it('shows tiebreaker definitions on demand and closes them with Escape', async () => {
  const user = userEvent.setup()
  render(<Directory tab="Standings" v={view()} />)
  expect(screen.queryByText('Game win rate')).toBeNull()
  const info = screen.getByRole('button', { name: 'About standings tiebreakers' })
  info.focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Opponents’ match win rate')).toBeTruthy()
  expect(screen.getByText('Game win rate')).toBeTruthy()
  expect(screen.getByText('Opponents’ game win rate')).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(info.getAttribute('aria-expanded')).toBe('false')
})

it('opens the directory search focused and clears it on close', async () => {
  const user = userEvent.setup()
  render(<Directory tab="Standings" v={view()} />)
  await user.click(screen.getByRole('button', { name: 'Open search' }))
  const input = screen.getByLabelText(/Search players/)
  expect(document.activeElement).toBe(input)
  await user.keyboard('Second')
  expect(screen.getAllByRole('row')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Close search' }))
  expect(screen.getAllByRole('row')).toHaveLength(3)
})

it('sorts prize odds, links to the right player and groups only eligible Legends', async () => {
  const user = userEvent.setup()
  const v = view()
  const odds = {
    rank: 1,
    top8: 0.1,
    top58: 0.6,
    cash: 0.8,
    minimum: 0,
    worst: 109,
    best: null,
    legendRank: null,
    field: 0,
  }
  v.forecast = {
    round: 6,
    live: null,
    trials: 5000,
    reset: false,
    players: {
      a: odds,
      b: { ...odds, rank: 2, top8: 0.3, best: 1, legendRank: 1, field: 1 },
    },
  }
  const { rerender } = render(<PrizeRace v={v} page="odds" />)
  await user.click(screen.getByRole('button', { name: 'Top 8' }))
  expect(screen.getAllByRole('row')[1].textContent).toContain('Second')
  await user.type(screen.getByLabelText('Search Day 2 players and legends'), 'Riven')
  expect(screen.queryByText('First')).toBeNull()
  await user.click(screen.getByText('Second'))
  expect(v.openPlayer).toHaveBeenCalledWith('b')
  rerender(<PrizeRace v={v} page="best" />)
  expect(screen.getByText('Riven')).toBeTruthy()
  expect(screen.getByText('100%')).toBeTruthy()
  expect(screen.queryByText('First')).toBeNull()
  rerender(<PrizeRace v={v} page="rewards" />)
  expect(screen.getByText('$10,000')).toBeTruthy()
})

it('opens a long player schedule on the latest phase and keeps all rounds reachable', async () => {
  const v = view()
  const user = userEvent.setup()
  const pair = v.event.matches[0]
  const matches = Array.from({ length: 15 }, (_, i) => ({
    ...pair,
    id: 'match' + (i + 1),
    round: i + 1,
  }))
  const playerView = { ...v, ...indexEvent({ ...v.event, matches }) }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Detail where={{ player: 'a' }} v={playerView} close={vi.fn()} />
    </QueryClientProvider>,
  )
  const rounds = () =>
    Array.from(
      document.querySelectorAll('.history .roundLink'),
      (btn) => btn.textContent?.match(/^R\d+/)?.[0],
    )
  expect(rounds()).toEqual(['R15', 'R14', 'R13'])
  await user.click(screen.getByRole('button', { name: 'Day 2' }))
  expect(rounds()).toEqual(['R12', 'R11', 'R10', 'R9', 'R8', 'R7'])
  await user.click(screen.getByRole('button', { name: 'Day 1' }))
  expect(rounds()).toEqual(['R6', 'R5', 'R4', 'R3', 'R2', 'R1'])
  await user.click(document.querySelector('.history .outcome')!)
  expect(v.openMatch).toHaveBeenCalledWith('match6')
})

it('retains all eligible Best-Of players when distributing the groups across desktop columns', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  const v = view()
  const players = ['rad-149', 'rad-173', 'ven-145', 'unl-189', 'unl-183', 'unl-183'].map(
    (legend, i) => ({ ...v.event.players[0], name: 'Player ' + i, id: 'p' + i, legend }),
  )
  const chances = players.map(
    (p, i) =>
      [
        p.id,
        {
          rank: i + 1,
          top8: 0,
          top58: 0,
          cash: 0,
          minimum: 0,
          worst: 90,
          best: 0.5,
          legendRank: 1,
          field: 1,
        },
      ] as const,
  )
  v.players = new Map(players.map((p) => [p.id, p]))
  v.forecast = {
    round: 6,
    live: null,
    trials: 5000,
    reset: false,
    players: Object.fromEntries(chances),
  }
  render(<PrizeRace v={v} page="best" />)
  expect(document.querySelectorAll('.bestColumn')).toHaveLength(3)
  expect(document.querySelectorAll('.bestGrid section')).toHaveLength(4)
  expect(document.querySelectorAll('.bestGrid button')).toHaveLength(players.length)
  expect(
    [...document.querySelectorAll('#best-rad-149 button b')].map((node) => node.textContent),
  ).toEqual(['Player 0', 'Player 1'])
})

it('groups all EU prize picks in tens and preserves pick numbers when searching without a forecast', async () => {
  const user = userEvent.setup()
  render(<PrizeRace v={view()} page="draft" />)
  const tiles = () => Array.from(document.querySelectorAll('.draftTier button'))
  expect(
    Array.from(
      document.querySelectorAll('.draftTier'),
      (row) => row.querySelectorAll('button').length,
    ),
  ).toEqual([10, 10, 10, 10, 10, 8])
  expect(new Set(tiles().map((t) => t.querySelector('img')?.src)).size).toBe(58)
  const search = screen.getByRole('textbox')
  await user.type(search, 'master yi')
  expect(tiles().map((t) => t.querySelector('span')?.textContent)).toEqual(['13', '44'])
  await user.clear(search)
  await user.type(search, 'Vendorty')
  await user.click(screen.getByRole('button', { name: /#15 Riven, The Exile/ }))
  expect(screen.getByRole('dialog').textContent).toContain('Drafted by Vendorty')
  await user.click(screen.getByRole('button', { name: 'Next pick' }))
  expect(screen.getByRole('dialog').textContent).toContain('Lee Sin')
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await user.clear(search)
  await user.type(search, '#58')
  expect(tiles()).toHaveLength(1)
  expect(tiles()[0].textContent).toContain("K'Sante")
})

it('selects a historical event without losing the current comparison', async () => {
  const current = view()
  const change = vi.fn()
  const v = {
    ...current,
    ...indexEvent(current.event, [sample({ ...current.event, info: featured[EU] })]),
  }
  const user = userEvent.setup()
  render(<Scope v={v} where={{ tab: 'Legends', legend: 'rad-149' }} change={change} />)
  await user.click(screen.getByRole('button', { name: /Stats/ }))
  await user.click(screen.getByRole('checkbox', { name: /North American/ }))
  expect(change).toHaveBeenCalledWith(expect.objectContaining({ scope: EU, legend: 'rad-149' }))
  await user.click(screen.getByRole('button', { name: 'This event' }))
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ scope: 'event' }))
})
it('accepts player-facing Riot links and preserves full numeric IDs', () => {
  expect(riotId('https://playriftbound.com/en-US/events/' + NA + '?round=2')).toBe(NA)
  expect(riotId(NA)).toBe(NA)
  expect(riotId('https://example.org/events/' + NA)).toBeUndefined()
})

it('offers city matches without submitting, picks dates in a calendar and keeps the results mounted', async () => {
  const { Tour } = await import('./Tour')
  const { Header } = await import('./Header')
  const get = vi.fn(
    async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes('open-meteo')
            ? {
                results: [
                  { name: 'Portland', country_code: 'US', latitude: 45.52, longitude: -122.68 },
                ],
              }
            : { items: [featured[NA]], next: null },
        ),
      ),
  )
  vi.stubGlobal('fetch', get)
  const user = userEvent.setup()
  const go = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Header current="events" go={go} />
      <Tour
        go={go}
        people={[]}
        page="events"
        queue={[]}
        circuit={Object.values(featured).map((t) => listing(t, 0))}
      />
    </QueryClientProvider>,
  )
  expect(screen.getByLabelText('Browse tournaments').getAttribute('aria-current')).toBe('page')
  expect(document.querySelectorAll('a[href="/players"], a[href="/stats"]')).toHaveLength(2)
  expect(screen.getByRole('link', { name: /World Showcase.*Shanghai/ })).toBeTruthy()
  const input = screen.getByLabelText('City, Riot event link or ID')
  const list = (await screen.findByRole('link', { name: featured[NA].name })).closest(
    '.finderList',
  )!
  await user.type(input, 'Portl')
  await user.click(await screen.findByRole('option', { name: /Portland/ }))
  expect((input as HTMLInputElement).value).toBe('')
  expect(screen.getByText('Portland, US')).toBeTruthy()
  expect(get.mock.calls.some(([url]) => url.includes('lat=45.52'))).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Clear location' }))
  expect(screen.queryByText('Portland, US')).toBeNull()
  expect(screen.getByText('Tracked events')).toBeTruthy()
  expect(screen.getByRole('columnheader', { name: 'Players' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /Events from/ }))
  await user.click(await screen.findByRole('button', { name: '30 days ago' }))
  expect(document.querySelector('.finderList')).toBe(list)
  expect(document.querySelector('select,input[type=date]')).toBeNull()
  await user.click(input)
  await user.paste('https://playriftbound.com/en-US/events/' + NA)
  await user.click(await screen.findByRole('option', { name: /Open tournament/ }))
  expect(go).toHaveBeenCalledWith({ event: NA }, true)
})
it('links both the player tile and tournament detail to a career profile', () => {
  const v = view()
  const { rerender } = render(<Directory tab="Players" v={v} />)
  expect(screen.getByRole('link', { name: 'View profile for First' }).getAttribute('href')).toBe(
    '/players/a',
  )
  rerender(
    <QueryClientProvider client={new QueryClient()}>
      <Detail where={{ player: 'a' }} v={v} close={vi.fn()} />
    </QueryClientProvider>,
  )
  expect(screen.getByRole('link', { name: 'View profile for First' }).getAttribute('href')).toBe(
    '/players/a',
  )
})

it('opens the selected Legend’s top players and switches back to comparison', async () => {
  const user = userEvent.setup()
  const v = view()
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  const { rerender } = render(<Legends v={v} where={{}} />)
  await user.click(screen.getByRole('button', { name: /Top players for Riven/ }))
  expect(v.compare).toHaveBeenCalledWith('rad-149', 'ogn-247')
  rerender(<Legends v={v} where={{ legend: 'rad-149', vs: 'ogn-247' }} />)
  expect(screen.getByRole('link', { name: /Second/ }).getAttribute('href')).toBe('/players/b')
  expect(screen.queryByRole('link', { name: /Third/ })).toBeNull()
  await user.click(screen.getByText('Compare legends'))
  expect(screen.getByLabelText('Swap legends')).toBeTruthy()
})
it('searches the global directory by name and tag without submitting or replacing the list', async () => {
  const { PlayersPage } = await import('./PlayersPage')
  const { rosterEvent } = await import('../players')
  const { directoryPage } = await import('../server/directory')
  const feed = { events: [rosterEvent(view().event)!], revision: 'test', stale: false }
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url.includes('/api/players')
        ? directoryPage(feed, new URL(url, 'http://localhost').searchParams)
        : { queue: [] },
    ),
  )
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlayersPage go={vi.fn()} />
    </QueryClientProvider>,
  )
  const input = screen.getByLabelText('Search name or Riot ID')
  const list = document.querySelector('.playerList')
  await screen.findByRole('link', { name: /First/ })
  await user.type(input, 'SECOND #na2')
  expect(screen.getByRole('link', { name: /Second/ }).getAttribute('href')).toBe('/players/b')
  expect(screen.queryByRole('link', { name: /First/ })).toBeNull()
  await user.clear(input)
  await screen.findByRole('link', { name: /First/ })
  await user.click(screen.getByTitle('All Legends'))
  await user.click(await screen.findByRole('option', { name: /Riven/ }))
  expect(screen.queryByRole('link', { name: /First/ })).toBeNull()
  expect(document.querySelector('.playerList')).toBe(list)
})

it('keeps the top five, Best-Of winners and followed players once with their actual ranks', async () => {
  const { TopPlayers } = await import('./TopPlayers')
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: String(i + 1),
    name: 'Player ' + (i + 1),
    tag: '',
    aliases: [],
    events: 1,
    legend: 'rad-149',
    total: 10,
    wins: 10 - i,
    losses: i,
    draws: 0,
    rank: i + 1,
    tier: 2,
    bestOf: i === 0 || i === 6 || i === 8,
    score: 10 - i,
  }))
  const { rerender } = render(<TopPlayers code="rad-149" rows={rows} />)
  expect(screen.getAllByRole('link').map((a) => a.querySelector('b')?.textContent)).toEqual([
    '1',
    '2',
    '3',
    '4',
    '5',
    '7',
    '9',
  ])
  rerender(<TopPlayers code="rad-149" rows={rows} saved={new Set(['2', '9', '10'])} />)
  const links = screen.getAllByRole('link')
  expect(links).toHaveLength(8)
  expect(links.map((a) => a.querySelector('b')?.textContent)).toEqual([
    '1',
    '2',
    '3',
    '4',
    '5',
    '7',
    '9',
    '10',
  ])
  expect(links[5].hasAttribute('data-followed')).toBe(false)
  expect(links[6].hasAttribute('data-followed')).toBe(true)
  expect(links[5].querySelector('.honors')?.textContent).toBe('Best-OfRC')
  expect(links[4].nextElementSibling).toBe(links[5])
  links[0].parentElement!.scrollTop = 120
  rerender(<TopPlayers code="sfd-185" rows={rows} />)
  expect(screen.getAllByRole('link')[0].parentElement?.scrollTop).toBe(0)
})

it('labels the registration list before play and counts active players within the filter', async () => {
  const user = userEvent.setup()
  const v = view()
  const { rerender } = render(
    <Directory tab="Players" v={{ ...v, event: { ...v.event, status: 'UNSTARTED' } }} />,
  )
  expect(screen.getByText('registered')).toBeTruthy()
  expect(screen.queryByText(/\d+ active/)).toBeNull()
  rerender(<Directory tab="Players" v={v} />)
  expect(screen.getByText('2 active')).toBeTruthy()
  await user.type(screen.getByRole('textbox'), 'First')
  expect(screen.getByText('1 active')).toBeTruthy()
})

it('places the set number after the whole form heading', async () => {
  const { EventPreview } = await import('./Tour')
  render(<EventPreview v={view()} people={[]} go={vi.fn()} />)
  const title = screen.getByRole('button', { name: /Radiance form/ })
  expect(title.textContent).toBe('Radiance form Set 5')
})

it('labels the profile follow toggle and keeps table stars compact', async () => {
  const { CareerPage } = await import('./Career')
  const { careerFor } = await import('../career')
  const v = view()
  const data = careerFor('a', [v.event])!
  const user = userEvent.setup()
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <CareerPage data={data} go={vi.fn()} />
    </QueryClientProvider>,
  )
  const button = screen.getByLabelText('Follow First')
  expect(button.textContent).toBe('Follow')
  await user.click(button)
  expect(screen.getByLabelText('Unfollow First').textContent).toBe('Following')
  expect(button.getAttribute('aria-pressed')).toBe('true')
  await user.click(button)
  expect(button.textContent).toBe('Follow')
  unmount()
  render(<Directory tab="Players" v={v} />)
  expect(screen.getByLabelText('Follow First').textContent).toBe('')
})

it('shows an explicit DQ alongside ordinary drops without inferring penalties', () => {
  const v = view()
  v.event.players[0].status = 'DISQUALIFIED'
  const { rerender } = render(<Directory tab="Players" v={v} />)
  expect(screen.getByTitle('Disqualified').closest('article')?.textContent).toContain('First')
  expect(screen.getByText('dropped').closest('article')?.textContent).toContain('Second')
  rerender(<Directory tab="Standings" v={v} />)
  expect(screen.getByText('DQ').closest('tr')?.textContent).toContain('First')
})

it('links resolved profiles from public standings without opening the schedule or exposing hidden rosters', async () => {
  const v = view()
  v.event.players[0].profileId = 'resolved'
  const { rerender } = render(<Directory tab="Standings" v={v} />)
  const link = screen.getByRole('link', { name: 'View profile for First' })
  expect(link.getAttribute('href')).toBe('/players/resolved')
  link.addEventListener('click', (event) => event.preventDefault())
  await userEvent.click(link)
  expect(v.openPlayer).not.toHaveBeenCalled()
  await userEvent.click(screen.getByText('First'))
  expect(v.openPlayer).toHaveBeenCalledWith('a')
  v.event.info = { ...featured[NA], id: '1234567890123456', listed: false }
  rerender(<Directory tab="Standings" v={v} />)
  expect(screen.queryByRole('link', { name: /View profile/ })).toBeNull()
})
