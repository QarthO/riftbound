import { lookupLegend } from './legend-data'
import type { Match, Player, Tournament } from './model'

export function legendCode(code: string | null) {
  return lookupLegend(code)?.code ?? code?.trim().toLowerCase()
}

function tally() {
  return { wins: 0, losses: 0, draws: 0, doubleLosses: 0 }
}
export type Tally = ReturnType<typeof tally>
export function played(t: Tally) {
  return t.wins + t.losses + t.draws
}
export function winRate(t?: Tally) {
  return t && played(t) ? t.wins / played(t) : null
}
export function rateLabel(t?: Tally) {
  const rate = winRate(t)
  return rate == null ? '—' : (rate * 100).toFixed(1) + '%'
}
function add(t: Tally, result: Match['result'], side: 'a' | 'b') {
  if (result === side) t.wins++
  else if (result === 'draw') t.draws++
  else {
    t.losses++
    if (result === 'double-loss') t.doubleLosses++
  }
}

export type LegendStats = Tally & {
  code: string
  players: Set<string>
  opponents: Map<string, Tally>
  field: Tally
}

// Count players who received a pairing, including byes, even if they later dropped.
export function legendStats(
  event: Pick<Tournament, 'matches'>,
  players: Map<string, Player>,
  before = Infinity,
) {
  const byCode = new Map<string, LegendStats>()
  const field = new Set<string>()
  function entry(id: string) {
    field.add(id)
    const code = legendCode(players.get(id)?.legend ?? null)
    if (!code) return
    let row = byCode.get(code)
    if (!row) {
      row = { ...tally(), code, players: new Set(), opponents: new Map(), field: tally() }
      byCode.set(code, row)
    }
    row.players.add(id)
    return row
  }
  let reported = 0
  for (const m of event.matches) {
    if (m.round >= before) continue
    const a = entry(m.a)
    const b = m.b ? entry(m.b) : undefined
    if (!m.b || !m.result || m.result === 'bye') continue
    reported++
    for (const [row, opponent, side] of [
      [a, b, 'a'],
      [b, a, 'b'],
    ] as const) {
      if (!row) continue
      add(row, m.result, side)
      if (!opponent || row === opponent) continue
      add(row.field, m.result, side)
      const pair = row.opponents.get(opponent.code) ?? tally()
      add(pair, m.result, side)
      row.opponents.set(opponent.code, pair)
    }
  }
  const rows = [...byCode.values()].sort(
    (a, b) => b.players.size - a.players.size || a.code.localeCompare(b.code),
  )
  return { byCode, rows, fieldSize: field.size, reported }
}
export type LegendBook = ReturnType<typeof legendStats>

export function rankLegends(
  book: LegendBook,
  value: (row: LegendStats) => number | null = winRate,
  desc = true,
) {
  return book.rows.slice().sort((a, b) => {
    const x = value(a),
      y = value(b)
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    return (x - y) * (desc ? -1 : 1)
  })
}

export function selection(book: LegendBook, legend?: string, vs?: string) {
  const requested = book.byCode.get(legend ?? '')
  const opponent = book.byCode.get(vs ?? '')
  if (requested && opponent && requested !== opponent) return { left: requested, right: opponent }
  const ranked = rankLegends(book)
  const left = requested ?? ranked.find((row) => row !== opponent) ?? ranked[0]
  const right = opponent && opponent !== left ? opponent : ranked.find((row) => row !== left)
  return { left, right }
}

// Model a decisive match. Compare smoothed odds against other legends (Log5),
// then give each direct encounter one vote against a ten-match prior.
const prior = 10
export function estimate(book: LegendBook, first: string | null, second: string | null) {
  const a = legendCode(first),
    b = legendCode(second)
  if (!a || !b) return null
  if (a === b) return { left: 50, right: 50, meetings: 0, mirror: true }
  const left = book.byCode.get(a),
    right = book.byCode.get(b)
  if (!left || !right) return null
  const h = left.opponents.get(b) ?? tally()
  const wins = h.wins,
    losses = h.losses - h.doubleLosses
  const meetings = wins + losses
  function fieldOdds(row: LegendStats, w: number, l: number) {
    const t = row.field
    return (t.wins - w + prior / 2) / (t.losses - t.doubleLosses - l + prior / 2)
  }
  const hasResults = (row: LegendStats) =>
    row.field.wins + row.field.losses > row.field.doubleLosses
  if (!hasResults(left) || !hasResults(right)) return null
  const x = fieldOdds(left, wins, losses),
    y = fieldOdds(right, losses, wins)
  const probability = (wins + (prior * x) / (x + y)) / (meetings + prior)
  // Break exact half-percent ties consistently in both orientations.
  const percent = a < b ? Math.round(100 * probability) : 100 - Math.round(100 * (1 - probability))
  return { left: percent, right: 100 - percent, meetings, mirror: false }
}
