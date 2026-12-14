import { bestOfWinners } from './prizes'
import { EU, NA, eventInfo } from './events'
import { disqualified, type Tournament } from './model'
import { legendCode } from './legend-stats'

export const playerKey = (id: string) => /^[A-Za-z0-9_-]{1,90}$/.test(id)
export function publicRoster(event: Tournament) {
  const info = eventInfo(event)
  return (
    (info.listed || info.id === NA || info.id === EU) &&
    (!info.team || event.status === 'UNSTARTED')
  )
}
export function careerFor(canonical: string, events: Tournament[], legacy?: string) {
  const entries = [...new Map(events.map((e) => [eventInfo(e).id, e])).values()]
    .filter(publicRoster)
    .flatMap((event) => {
      const archived = event.info?.id === EU || event.info?.id.startsWith('uvs-')
      const id = archived && legacy ? legacy : canonical
      const player = event.players.find((p) => p.id === id)
      if (!player) return []
      const info = eventInfo(event)
      const swiss = event.rounds
        .filter((r) => r.stage !== 3)
        .flatMap((r) => r.standings.filter((s) => s.playerId === id))
        .at(-1)
      const matches = event.matches
        .filter((m) => m.a === id || m.b === id)
        .sort((a, b) => a.round - b.round)
        .map((m) => {
          const side = m.a === id ? 'a' : 'b'
          const opp = event.players.find((p) => p.id === (side === 'a' ? m.b : m.a))
          const outcome =
            m.result === 'bye'
              ? 'Bye'
              : !m.result
                ? 'Pending'
                : m.result === 'draw'
                  ? 'D'
                  : m.result === side
                    ? 'W'
                    : 'L'
          const score = side === 'a' ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]
          return { round: m.round, id: m.id, opponent: opp?.name, outcome, score: score.join('–') }
        })
      const last = matches.at(-1)
      const playoff = last && event.rounds.find((r) => r.number === last.round && r.stage === 3)
      const size =
        playoff && info.cut ? info.cut / 2 ** (playoff.number - (info.swiss ?? 0) - 1) : null
      const placement =
        size === 2 && last?.outcome === 'W'
          ? 'Champion'
          : size === 2 && last?.outcome === 'L'
            ? 'Runner-up'
            : size
              ? 'Top ' + size
              : swiss
                ? '#' + swiss.rank
                : event.archiveRank
                  ? '#' + event.archiveRank
                  : null
      return [
        {
          info,
          inferred: id !== canonical,
          bestOf: bestOfWinners(event).has(id),
          player,
          matches,
          placement: disqualified(player) ? 'DQ' : placement,
          status: event.status,
          rank: disqualified(player) ? undefined : (swiss?.rank ?? event.archiveRank),
          updatedAt: event.updatedAt,
          ...results(matches),
        },
      ]
    })
    .sort((a, b) => b.info.start.localeCompare(a.info.start))
  if (!entries.length) return null
  const played = entries.filter((e) => e.matches.length)
  const player = played[0]?.player ?? entries[0].player
  const legends = new Map<string, typeof entries>()
  for (const entry of played) {
    const code = legendCode(entry.player.legend)
    if (code) legends.set(code, [...(legends.get(code) ?? []), entry])
  }
  const byLegend = [...legends]
    .map(([code, rows]) => ({
      code,
      rank: undefined as number | undefined,
      events: rows.length,
      ...results(rows.flatMap((e) => e.matches)),
    }))
    .sort((a, b) => b.total - a.total)
  return {
    player: { ...player, id: canonical },
    entries,
    byLegend,
    events: played.length,
    ...results(played.flatMap((e) => e.matches)),
  }
}
function results(matches: { outcome: string }[]) {
  const wins = matches.filter((m) => m.outcome === 'W').length
  const losses = matches.filter((m) => m.outcome === 'L').length
  const draws = matches.filter((m) => m.outcome === 'D').length
  const total = wins + losses + draws
  return { wins, losses, draws, total, rate: total ? ((wins * 100) / total).toFixed(1) + '%' : '—' }
}
export type Career = NonNullable<ReturnType<typeof careerFor>>
