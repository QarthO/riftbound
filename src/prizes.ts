import { disqualified } from './model'
import { EU, NA } from './events'
import { lookupLegend } from './legend-data'

export const prizeRules =
  'https://playriftbound.com/en-us/news/organizedplay/north-american-regional-championship-info/'
export const tiers = [
  { last: 1, amount: 10000 },
  { last: 2, amount: 5000 },
  { last: 4, amount: 2500 },
  { last: 8, amount: 1500 },
  { last: 16, amount: 1000 },
  { last: 32, amount: 500 },
  { last: 64, amount: 250 },
]
export const payout = (rank: number) =>
  rank > 0 ? (tiers.find((t) => rank <= t.last)?.amount ?? 0) : 0
export const money = (n: number) => '$' + n.toLocaleString('en-US')
export function bestLegend(legend: string | null) {
  const code = lookupLegend(legend)?.code
  return code && /^(unl|ven|rad)-/.test(code) ? code : null
}

export type Chances = {
  rank: number
  top8: number
  top58: number
  cash: number
  minimum: number
  // Worst placement permitted by a conservative points bound, independent of trials.
  worst: number
  best: number | null
  legendRank: number | null
  field: number
}
export type Forecast = {
  players: Record<string, Chances>
  round: number
  live: number | null
  trials: number
  reset: boolean
}
export function chance(value: number, decided = false) {
  if (decided) return value === 1 ? '100%' : '0%'
  if (value < 0.001) return '<0.1%'
  if (value > 0.999) return '>99.9%'
  return (value * 100).toFixed(1) + '%'
}

// Best-Of is decided by the last Day 2 Swiss board, before the playoff cut.
export function bestOfWinners(event: import('./model').Tournament) {
  const winners = new Set<string>()
  const info = event.info
  if (info?.id.startsWith('uvs-') && event.archiveAwards) {
    for (const p of event.players)
      if (!disqualified(p) && event.archiveAwards.includes(p.id)) winners.add(p.id)
    return winners
  }
  if (!info || ![NA, EU].includes(info.id)) return winners
  const board = (n?: number) =>
    event.rounds.find((r) => r.number === n && ['FINALIZED', 'COMPLETED'].includes(r.status))
      ?.standings
  const dayOne = board(info.dayOne),
    final = board(info.swiss)
  if (!dayOne || !final || info.threshold == null) return winners
  const excluded = new Set(event.players.filter(disqualified).map((p) => p.id))
  const qualified = new Set(
    dayOne
      .filter((s) => s.points >= info.threshold! && !excluded.has(s.playerId))
      .map((s) => s.playerId),
  )
  const rows = final.filter((s) => qualified.has(s.playerId)).sort((a, b) => a.rank - b.rank)
  if (rows.length !== qualified.size && !(info.id === EU && event.status === 'COMPLETED'))
    return winners
  const legends = new Map(event.players.map((p) => [p.id, bestLegend(p.legend)]))
  const seen = new Set<string>()
  for (const s of rows) {
    const code = legends.get(s.playerId)
    if (code && !seen.has(code)) {
      seen.add(code)
      winners.add(s.playerId)
    }
  }
  return winners
}
