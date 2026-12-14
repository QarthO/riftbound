import { bestOfWinners } from './prizes'
import { validId, eventInfo } from './events'
import { unpackSample, compatible, type Sample } from './history'
import { draftTitle } from './draft'
import { legendStats, estimate } from './legend-stats'
import { disqualified, type Tournament, type Standing, type Match, type Player } from './model'

import { pages } from './paths'
export { pages }
export type Page = (typeof pages)[number]
export type LocationState = {
  event?: string
  scope?: string
  tour?: 'events' | 'worlds'
  tab?: Page
  prizes?: 'odds' | 'best' | 'rewards' | 'draft'
  round?: number
  legend?: string
  vs?: string
  player?: string
  match?: string
  share?: string
}
// Bare round links predate the tab parameter and refer to that round's matches.
export function activePage(where: LocationState): Page {
  if (where.prizes && (!where.tab || where.tab === 'Standings')) return 'Prizes'
  return where.tab ?? (where.round ? 'Matches' : 'Standings')
}
export function parseLocation(raw: Record<string, unknown>): LocationState {
  const id = (x: unknown) =>
    typeof x === 'string' && /^[a-z0-9_-]{1,90}$/i.test(x) ? x : undefined
  const n = Number(raw.round)
  return {
    event: typeof raw.event === 'string' && validId(raw.event) ? raw.event : undefined,
    tour: raw.tour === 'events' || raw.tour === 'worlds' ? raw.tour : undefined,
    scope:
      typeof raw.scope === 'string' &&
      raw.scope.length <= 2048 &&
      (raw.scope === 'event' || raw.scope.split(',').every(validId))
        ? raw.scope
        : undefined,
    prizes:
      raw.prizes === 'odds' ||
      raw.prizes === 'best' ||
      raw.prizes === 'rewards' ||
      raw.prizes === 'draft'
        ? raw.prizes
        : undefined,
    tab: pages.find((p) => p === raw.tab),
    round: Number.isInteger(n) && n >= 1 && n <= (raw.event ? 128 : 15) ? n : undefined,
    legend: id(raw.legend),
    vs: id(raw.vs),
    player: id(raw.player),
    match: id(raw.match),
    share: id(raw.share),
  }
}
export const dayTwoPoints = 12
export type RankedStanding = Standing & { change: number | null; round: number }

export function indexEvent(event: Tournament, samples: Sample[] = [], scope?: string) {
  const players = new Map(event.players.map((p) => [p.id, p]))
  const rounds = new Map(event.rounds.map((r) => [r.number, r]))
  const matches = new Map(event.matches.map((m) => [m.id, m]))
  const standings = event.rounds.findLast((r) => r.standings.length > 0)
  // Players missing from the next stage keep their last published rank and record.
  const latestByPlayer = new Map<string, RankedStanding>()
  const boards = new Map<number, Map<string, RankedStanding>>()
  for (const round of event.rounds) {
    const previous = boards.get(round.number - 1)
    const rows = new Map<string, RankedStanding>()
    for (const s of round.standings) {
      const before = previous?.get(s.playerId)
      const row = { ...s, round: round.number, change: before ? before.rank - s.rank : null }
      rows.set(s.playerId, row)
      latestByPlayer.set(s.playerId, row)
    }
    boards.set(round.number, rows)
  }
  // The cut is based on the final Day 1 points, even if later Swiss standings reset.
  const info = eventInfo(event)
  const dayOne = info.dayOne ? rounds.get(info.dayOne) : undefined
  const dayTwo = new Map<string, 'Advanced' | 'Eliminated'>()
  if (dayOne && info.threshold != null && ['FINALIZED', 'COMPLETED'].includes(dayOne.status)) {
    for (const s of dayOne.standings)
      if (!disqualified(players.get(s.playerId)))
        dayTwo.set(s.playerId, s.points >= info.threshold ? 'Advanced' : 'Eliminated')
  }
  function playerStatus(p: Player) {
    if (disqualified(p)) return p.status
    return dayTwo.get(p.id) === 'Eliminated' ? 'ELIMINATED' : p.status
  }
  const board = standings ? boards.get(standings.number)! : new Map<string, RankedStanding>()
  const latest = event.rounds.at(-1)
  const history = new Map<string, Match[]>()
  for (const match of event.matches)
    for (const id of [match.a, match.b]) {
      if (!id) continue
      const list = history.get(id) ?? []
      list.push(match)
      history.set(id, list)
    }
  for (const list of history.values()) list.sort((a, b) => a.round - b.round)
  const sources = samples.filter((s) => s.info.id !== info.id && compatible(info, s.info))
  const selected =
    scope === 'event'
      ? [info.id]
      : (scope?.split(',') ?? [info.id, ...sources.map((s) => s.info.id)])
  const series = [
    {
      info,
      players,
      matches: event.matches,
      awards: [...bestOfWinners(event)],
      end: event.rounds.at(-1)?.startedAt ?? event.updatedAt,
    },
    ...sources.map(unpackSample),
  ].sort((a, b) => a.info.start.localeCompare(b.info.start))
  const chosen = series.filter((s) => selected.includes(s.info.id))
  const included = chosen.length ? chosen : series.filter((s) => s.info.id === info.id)
  const pool = new Map(included.flatMap((s) => [...s.players]))
  const previous = included.filter(
    (s) => s.info.id !== info.id && Date.parse(s.end) < Date.parse(info.start),
  )
  const books = new Map<number, ReturnType<typeof legendStats>>()
  function legends(before = Infinity) {
    let book = books.get(before)
    if (!book) {
      const rows =
        before === Infinity
          ? included.flatMap((s) => s.matches)
          : [
              ...previous.flatMap((s) => s.matches),
              ...(included.some((s) => s.info.id === info.id)
                ? event.matches.filter((m) => m.round < before)
                : []),
            ]
      book = legendStats({ ...event, matches: rows }, pool)
      books.set(before, book)
    }
    return book
  }
  function matchOdds(m: Match) {
    if (!m.b) return null
    return estimate(
      legends(m.round),
      players.get(m.a)?.legend ?? null,
      players.get(m.b)?.legend ?? null,
    )
  }
  return {
    event,
    info,
    series,
    included,
    previous,
    pool,
    players,
    rounds,
    matches,
    history,
    standings,
    board,
    boards,
    latestByPlayer,
    dayTwo,
    playerStatus,
    latest,
    legends,
    matchOdds,
  }
}
export type Info = ReturnType<typeof indexEvent>
export type Actions = {
  compare: (legend: string, vs: string) => void
  openRound: (n: number) => void
  openPlayer: (id: string) => void
  openMatch: (id: string) => void
  navigate: (tab: Page) => void
  openPrizes?: (page: NonNullable<LocationState['prizes']>, legend?: string) => void
  forecast?: import('./prizes').Forecast | null
  forecastFailed?: boolean
  saved: Set<string>
  toggle: (id: string) => void
}
export type View = Info & Actions
export const pct = (n: number) => Number((100 * n).toFixed(2)) + '%'
export const record = (s?: Pick<Standing, 'wins' | 'losses' | 'draws'>) =>
  s ? [s.wins, s.losses, s.draws].join('–') : '—'
export const table = (m: Match) => (m.b ? (m.table ? 'Table ' + m.table : 'Match') : 'Bye')
export const stageName = (n: number) =>
  n <= 6
    ? 'Day 1 Swiss'
    : n <= 12
      ? 'Day 2 Swiss'
      : n === 13
        ? 'Quarterfinals'
        : n === 14
          ? 'Semifinals'
          : 'Final'
export const playerLabel = (p: Player) => p.name + (p.tag ? '#' + p.tag : '')
export const isPlaying = (s?: string) => s === 'IN_PROGRESS'
export function currentMatch(v: Info, p: Player) {
  if (v.playerStatus(p) !== 'ACTIVE' || v.event.status !== 'IN_PROGRESS') return
  return v.history
    .get(p.id)
    ?.findLast((m) => m.b && !m.result && isPlaying(v.rounds.get(m.round)?.status))
}
export function titleFor(event: Tournament, where: LocationState) {
  if (where.tour)
    return where.tour === 'worlds' ? 'World Showcase · Qualification' : 'Riftbound tournaments'
  const name = (id: string) => event.players.find((p) => p.id === id)?.name
  const m = event.matches.find((m) => m.id === where.match)
  if (m) return [name(m.a), m.b ? name(m.b) : 'Bye'].join(' vs ') + ' · Round ' + m.round
  if (where.player && name(where.player)) return name(where.player) + ' · Player schedule'
  if (where.prizes === 'draft' && activePage(where) === 'Prizes') return draftTitle
  const info = eventInfo(event)
  const nameWithGame = /\briftbound\b/i.test(info.name) ? info.name : 'Riftbound ' + info.name
  const date =
    info.date ??
    new Date(info.start).toLocaleDateString('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  const location = info.city && !info.name.includes(info.city.split(',')[0]) ? info.city : ''
  const tab = activePage(where)
  let section: string = tab
  if (tab === 'Standings' && !where.round) {
    if (event.status === 'UNSTARTED') section = 'Preview'
    if (event.status === 'COMPLETED') section = 'Results'
  }
  return (
    (where.prizes
      ? 'Prizes · ' +
        (where.prizes === 'best' ? 'Best-Of' : where.prizes === 'odds' ? 'Player odds' : 'Rewards')
      : section) +
    (where.round ? ' · Round ' + where.round : '') +
    ' | ' +
    [nameWithGame, location, date].filter(Boolean).join(' · ')
  )
}
export function progress(matches: Match[]) {
  const tables = matches.filter((m) => m.b)
  const reported = tables.filter((m) => m.result).length
  return {
    total: tables.length,
    reported,
    left: tables.length - reported,
    byes: matches.length - tables.length,
  }
}
export function normalizeSearch(text: string) {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .trim()
}
