import type { Tournament, Standing, Match, Player } from './model'

export const pages = [
  'Matches',
  'Standings',
  'Players',
  'Schedule',
  'Bracket',
  'Following',
] as const
export type Page = (typeof pages)[number]
export type LocationState = {
  tab?: Page
  round?: number
  player?: string
  match?: string
  share?: string
}
export function parseLocation(raw: Record<string, unknown>): LocationState {
  const id = (x: unknown) =>
    typeof x === 'string' && /^[a-z0-9_-]{1,90}$/i.test(x) ? x : undefined
  const n = Number(raw.round)
  return {
    tab: pages.find((p) => p === raw.tab),
    round: Number.isInteger(n) && n >= 1 && n <= 15 ? n : undefined,
    player: id(raw.player),
    match: id(raw.match),
    share: id(raw.share),
  }
}
export type RankedStanding = Standing & { change: number | null }

export function indexEvent(event: Tournament) {
  const players = new Map(event.players.map((p) => [p.id, p]))
  const rounds = new Map(event.rounds.map((r) => [r.number, r]))
  const matches = new Map(event.matches.map((m) => [m.id, m]))
  const standings = event.rounds.findLast((r) => r.standings.length > 0)
  const boards = new Map<number, Map<string, RankedStanding>>()
  for (const round of event.rounds) {
    const previous = boards.get(round.number - 1)
    const rows = new Map<string, RankedStanding>()
    for (const s of round.standings) {
      const before = previous?.get(s.playerId)
      rows.set(s.playerId, { ...s, change: before ? before.rank - s.rank : null })
    }
    boards.set(round.number, rows)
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
  return { event, players, rounds, matches, history, standings, board, boards, latest }
}
export type Info = ReturnType<typeof indexEvent>
export type Actions = {
  openRound: (n: number) => void
  openPlayer: (id: string) => void
  openMatch: (id: string) => void
  navigate: (tab: Page) => void
  saved: Set<string>
  toggle: (id: string) => void
}
export type View = Info & Actions
export const pct = (n: number) => Number((100 * n).toFixed(2)) + '%'
export const record = (s?: Standing) => (s ? [s.wins, s.losses, s.draws].join('–') : '—')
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
  if (p.status !== 'ACTIVE' || v.event.status !== 'IN_PROGRESS') return
  return v.history
    .get(p.id)
    ?.findLast((m) => m.b && !m.result && isPlaying(v.rounds.get(m.round)?.status))
}
export function titleFor(event: Tournament, where: LocationState) {
  const name = (id: string) => event.players.find((p) => p.id === id)?.name
  const m = event.matches.find((m) => m.id === where.match)
  if (m) return [name(m.a), m.b ? name(m.b) : 'Bye'].join(' vs ') + ' · Round ' + m.round
  if (where.player && name(where.player)) return name(where.player) + ' · Player schedule'
  return (
    (where.tab ?? 'Matches') +
    (where.round ? ' · Round ' + where.round : '') +
    ' | Riftbound NA Regional Championships'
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
