import { playerKey, publicRoster } from './career'
import { eventInfo, type EventInfo } from './events'
import { legendCode } from './legend-stats'
import type { Match, Player, Tournament } from './model'

type Field = Pick<EventInfo, 'id' | 'name' | 'type' | 'start'>
type Appearance = Pick<Player, 'id' | 'name' | 'tag' | 'legend'> & {
  paired: boolean
  wins: number
  losses: number
  draws: number
}
export type PlayerEvent = { info: Field; rows: Appearance[] }
export type PlayerFeed = { events: PlayerEvent[]; stale: boolean; revision: string }

// The local match keys in comparison samples are event-prefixed. Only the
// original player ID is a cross-event identity. Never join display names.
export function playerEvent({
  info,
  players,
  matches,
}: {
  info: Field
  players: Map<string, Player>
  matches: Match[]
}): PlayerEvent {
  const rows = new Map<string, Appearance>()
  for (const [key, p] of players) {
    if (!playerKey(p.id)) continue
    rows.set(key, {
      id: p.id,
      name: p.name,
      tag: p.tag,
      legend: legendCode(p.legend) ?? null,
      paired: false,
      wins: 0,
      losses: 0,
      draws: 0,
    })
  }
  for (const m of matches) {
    for (const side of ['a', 'b'] as const) {
      const row = rows.get(m[side] ?? '')
      if (!row) continue
      row.paired = true
      if (!m.b || !m.result || m.result === 'bye') continue
      if (m.result === side) row.wins++
      else if (m.result === 'draw') row.draws++
      else row.losses++
    }
  }
  return { info, rows: [...rows.values()] }
}
export function rosterEvent(event: Tournament) {
  if (!publicRoster(event) || !event.players.length) return null
  const { id, name, type, start } = eventInfo(event)
  return playerEvent({
    info: { id, name, type, start },
    players: new Map(event.players.map((p) => [p.id, p])),
    matches: event.matches,
  })
}

export function level(t: Field) {
  if (t.type === 'WORLD_CHAMPIONSHIP' || t.type === 'WORLD_SHOWCASE') return 3
  if (/REGIONAL_QUALIFIER/.test(t.type) || /\b(?:regional qualifier|RQ)\b/i.test(t.name)) return 1
  if (
    t.type === 'CONTINENTAL' ||
    t.type === 'REGIONAL_CHAMPIONSHIP' ||
    (t.type === 'REGIONAL' && /regional championship/i.test(t.name))
  )
    return 2
  if (t.type === 'REGIONAL') return 1
  return 0
}
export const tiers = ['Local', 'RQ', 'RC', 'Worlds']
export type PlayerSummary = {
  id: string
  name: string
  tag: string
  aliases: string[]
  legend: string | null
  events: number
  wins: number
  losses: number
  draws: number
  total: number
  tier: number
  score: number
}
export function summarize(events: PlayerEvent[], legend?: string) {
  const players = new Map<string, PlayerSummary>()
  const byId = new Map(events.map((e) => [e.info.id, e]))
  for (const e of [...byId.values()].sort((a, b) => b.info.start.localeCompare(a.info.start))) {
    const tier = level(e.info)
    for (const row of e.rows) {
      if (legend && row.legend !== legend) continue
      const { id, name, tag, wins, losses, draws } = row
      let p = players.get(id)
      if (!p) {
        p = {
          id,
          name,
          tag,
          aliases: [],
          legend: null,
          events: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          total: 0,
          tier: 0,
          score: 0,
        }
        players.set(id, p)
      }
      const alias = name + (tag ? '#' + tag : '')
      if (!p.aliases.includes(alias)) p.aliases.push(alias)
      if (!row.paired) continue
      if (!p.events) {
        p.name = name
        p.tag = tag
      }
      p.legend ??= row.legend
      p.events++
      const count = wins + losses + draws
      if (!count) continue
      p.wins += wins
      p.losses += losses
      p.draws += draws
      p.total += count
      p.tier = Math.max(p.tier, tier)
      // Start with two wins in eight matches. Apply the tier per match so a
      // single championship appearance cannot upgrade a whole local career.
      p.score += wins * [0.4, 0.5, 1, 1.2][tier]
    }
  }
  return [...players.values()].map((p) => ({ ...p, score: (p.score + 2) / (p.total + 8) }))
}
export function topPlayers(events: PlayerEvent[], code: string) {
  return summarize(events, code)
    .filter((p) => p.total > 0)
    .sort(
      (a, b) =>
        b.score - a.score || b.total - a.total || b.tier - a.tier || a.id.localeCompare(b.id),
    )
    .slice(0, 5)
}
