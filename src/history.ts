import { eventInfo, type EventInfo } from './events'
import type { Tournament, Match, Player } from './model'

// Compact event-local indices keep the comparison feed independent of deep standings and games.
export type Sample = {
  info: EventInfo
  end: string
  players: [string, string, string | null][]
  pairs: [number, number, number, Match['result'], string, number, number][]
}
export function sample(e: Tournament): Sample {
  const index = new Map(e.players.map((p, i) => [p.id, i]))
  return {
    info: eventInfo(e),
    end: e.updatedAt,
    players: e.players.map((p) => [p.id, p.name, p.legend]),
    pairs: e.matches.map((m) => [
      m.round,
      index.get(m.a)!,
      m.b ? index.get(m.b)! : -1,
      m.result,
      m.id,
      m.scoreA,
      m.scoreB,
    ]),
  }
}
export function compatible(a: EventInfo, b: EventInfo) {
  return (
    a.pool !== 'Unknown' &&
    a.pool === b.pool &&
    a.format === 'CONSTRUCTED' &&
    b.format === a.format &&
    !a.team &&
    !b.team
  )
}
export function unpackSample(s: Sample) {
  const keys = s.players.map(([id]) => s.info.id + ':' + id)
  const players = new Map<string, Player>(
    s.players.map(([id, name, legend], i) => [keys[i], { id, name, legend, tag: '', status: '' }]),
  )
  const matches: Match[] = s.pairs.map(([round, a, b, result, id, scoreA, scoreB]) => ({
    id,
    a: keys[a],
    b: keys[b] ?? null,
    round,
    table: null,
    scoreA,
    scoreB,
    games: [],
    result,
  }))
  return { info: s.info, end: s.end, players, matches }
}
