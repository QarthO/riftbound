import { type EventInfo } from './events'
import { level } from './players'
import { played, winRate } from './legend-stats'
import type { Snapshot, Tournament } from './model'
import { historyStats, type StatsFeed } from './stats'

export type Listing = EventInfo & {
  state: 'live' | 'upcoming' | 'final' | 'scheduled'
  round?: number
  progress?: { reported: number; total: number }
  winner?: { name: string; legend: string | null; score: string }
}
export function champion(event: Tournament) {
  const last = event.rounds.at(-1)
  if (event.status !== 'COMPLETED' || last?.stage !== 3) return
  const matches = event.matches.filter((m) => m.round === last.number && m.b)
  const m = matches[0]
  if (matches.length !== 1 || (m.result !== 'a' && m.result !== 'b')) return
  const id = m.result === 'a' ? m.a : m.b
  const winner = event.players.find((p) => p.id === id)
  if (winner)
    return {
      name: winner.name,
      legend: winner.legend,
      score: m.result === 'a' ? m.scoreA + '–' + m.scoreB : m.scoreB + '–' + m.scoreA,
    }
}

export function listing(info: EventInfo, now: number, snapshot?: Snapshot): Listing {
  const e = snapshot?.event
  const round = e?.rounds.at(-1)?.number
  const live =
    e?.status === 'IN_PROGRESS' &&
    !snapshot?.stale &&
    now - Date.parse(e.updatedAt) < (priority(info) >= 10 ? 96 : 24) * 3600000
  const tables = live ? e.matches.filter((m) => m.round === round && m.b) : []
  const final = e?.status === 'COMPLETED'
  const state = final
    ? 'final'
    : live
      ? 'live'
      : Date.parse(info.start) >= now
        ? 'upcoming'
        : 'scheduled'
  return {
    ...info,
    state,
    round,
    progress: tables.length
      ? { reported: tables.filter((m) => m.result).length, total: tables.length }
      : undefined,
    registered: e?.players.length || info.registered,
    winner: e && champion(e),
  }
}
export function priority(t: EventInfo) {
  return (
    level(t) * 10 +
    (['SUMMONER_SKIRMISH', 'CHALLENGE_SERIES', 'NEXUS_CUP'].includes(t.type) ? 1 : 0)
  )
}
export function orderEvents(items: Listing[]) {
  const weight = { live: 0, upcoming: 1, scheduled: 2, final: 3 }
  return items.slice().sort((a, b) => {
    const tier = priority(b) - priority(a)
    const time = Date.parse(a.start) - Date.parse(b.start)
    return (
      weight[a.state] - weight[b.state] ||
      (a.state === 'live'
        ? tier || (b.registered ?? 0) - (a.registered ?? 0) || time
        : a.state === 'upcoming'
          ? time || tier
          : -time || tier) ||
      a.id.localeCompare(b.id)
    )
  })
}
type Fact = { code: string; matches: number; wins: number; entries: number; vs?: string }
export function highlights(feed: StatsFeed) {
  const view = historyStats(feed.events, {})
  const rows = view.rows.filter((r) => played(r) >= 100)
  const facts = rows.flatMap<Fact>((r) => {
    const pair = [...r.opponents]
      .filter(([code, t]) => code !== r.code && played(t) >= 50)
      .sort((a, b) => winRate(b[1])! - winRate(a[1])!)[0]
    return [
      {
        code: r.code,
        wins: r.wins,
        matches: played(r),
        entries: r.entries,
      },
      ...(pair
        ? [
            {
              code: r.code,
              wins: pair[1].wins,
              matches: played(pair[1]),
              entries: r.entries,
              vs: pair[0],
            },
          ]
        : []),
    ]
  })
  return { matches: view.matches, events: view.events.length, facts, stale: feed.stale }
}
export type Overview = {
  circuit: Listing[]
  queue: Listing[]
  recent: Listing[]
  qualifiers: NonNullable<Snapshot['qualifiers']>
  stats: ReturnType<typeof highlights>
  day: number
}
export function overviewCard(data: Overview, tour?: 'events' | 'worlds') {
  const jump = data.queue[0]
  const heading =
    tour === 'worlds' ? 'Road to Worlds' : tour === 'events' ? 'Tournaments' : 'Riftline'
  const sub =
    tour === 'worlds'
      ? 'Shanghai · Jan 22–23, 2027'
      : jump
        ? (jump.state === 'live' ? 'Live · ' : 'Up next · ') + jump.name
        : 'Riftbound tournaments'
  const note =
    data.qualifiers.length +
    ' / 24 Worlds spots earned · ' +
    data.stats.matches.toLocaleString('en-US') +
    ' matches'
  return {
    kind: 'event' as const,
    title: heading,
    heading,
    sub,
    note,
    description: sub + ' · ' + note,
    stale: data.stats.stale,
    tag: [jump?.id, jump?.state, data.qualifiers.length, data.stats.matches].join('-'),
    caption: 'Riftbound',
  }
}
