import { draftTitle, draftPicks } from './draft'
import type { Match, Player, Round, Snapshot } from './model'
import {
  activePage,
  progress,
  indexEvent,
  isPlaying,
  record,
  table,
  type LocationState,
} from './presentation'
import { legendName, legendTitle } from './legends'
import { played, rankLegends, rateLabel, selection, estimate } from './legend-stats'

export const draftPreview = {
  kind: 'draft' as const,
  tag: 'eu-draft-1',
  stale: false,
  title: draftTitle,
  description:
    'All 58 foil plated Legend picks in order. ' +
    draftPicks
      .slice(0, 3)
      .map((p) => '#' + p.rank + ' ' + legendName(p.code))
      .join(' · '),
}

import { NA, displayDate, stageLabel } from './events'

const matchState = (m: Match, round?: Round) =>
  m.result === 'double-loss'
    ? 'Double loss'
    : m.result === 'draw'
      ? 'Draw'
      : m.result === 'bye'
        ? 'Bye'
        : m.result
          ? 'Final'
          : isPlaying(round?.status)
            ? 'Live'
            : 'Paired'
const score = (m: Match) =>
  m.result === 'bye' ? 'Bye' : m.result || m.games.length ? m.scoreA + '–' + m.scoreB : 'vs'
function playerMatch(m: Match, id: string, players: Map<string, Player>) {
  const first = m.a === id
  const opponent = players.get((first ? m.b : m.a) ?? '')
  const prefix = 'R' + m.round + '   /   ' + table(m)
  if (!opponent) return prefix
  if (m.result === 'double-loss') return prefix + '   ·   Double loss vs ' + opponent.name
  const outcome = m.result === 'draw' ? 'Draw' : (first ? 'a' : 'b') === m.result ? 'Won' : 'Lost'
  const scores = first ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]
  const summary = m.result ? outcome + ' ' + scores.join('–') + ' vs ' : 'vs '
  return prefix + '   ·   ' + summary + opponent.name
}
export function revision({ event, stale, samples, qualifiers }: Snapshot) {
  // Invalidate shared previews on archive corrections and qualification changes as well as live scores.
  const deps = JSON.stringify([
    event.players.map((p) => p.profileId).filter(Boolean),
    samples?.map((s) => [s.info.id, s.end, s.pairs.length, s.players.flatMap((p) => p[3] ?? [])]),
    qualifiers,
  ])
  let hash = 0
  for (let i = 0; i < deps.length; i++) hash = (Math.imul(hash, 31) + deps.charCodeAt(i)) >>> 0
  return (
    '5-' +
    Date.parse(event.updatedAt).toString(36) +
    '-' +
    hash.toString(36) +
    (stale ? '-cached' : '')
  )
}
export function preview(snapshot: Snapshot, where: LocationState) {
  const { event, stale } = snapshot
  const v = indexEvent(event, snapshot.samples, where.scope)
  const label = (r: Round) => (r.stage === 3 ? stageLabel(event, r.number) : 'Round ' + r.number)
  const tournament = v.info.id === NA ? 'Riftbound NA Regional Championships' : v.info.name
  const tag = revision(snapshot)
  const current = v.latest
  const tab = activePage(where)
  const base = { stale, tag, caption: v.info.id === NA ? 'NA Regionals' : tournament }
  if (
    where.tour ||
    (!current && !where.player && tab !== 'Legends') ||
    (v.info.id !== NA && (tab === 'Schedule' || (tab === 'Bracket' && v.info.cut !== 8)))
  ) {
    const worlds = where.tour === 'worlds'
    const heading = where.tour ? (worlds ? 'Road to Worlds' : 'Tournaments') : v.info.name
    const sub = where.tour
      ? worlds
        ? 'Shanghai · Jan 22–23, 2027'
        : 'Find live, upcoming and past events'
      : [v.info.city, displayDate(v.info)].filter(Boolean).join(' · ')
    const note = where.tour
      ? (snapshot.qualifiers?.length ?? 0) + ' of 24 Worlds places earned'
      : v.info.pool +
        ' · ' +
        (current
          ? event.matches.length + ' matches'
          : event.players.length
            ? event.players.length + ' registered'
            : 'Awaiting pairings')
    return {
      ...base,
      kind: 'event' as const,
      title: heading,
      heading,
      sub,
      note,
      description: sub + ' · ' + note,
    }
  }
  const round = (where.round && v.rounds.get(where.round)) || current
  const currentMatches = event.matches.filter((m) => m.round === round?.number)
  const active = event.players.filter((p) => p.status === 'ACTIVE').length
  const count = event.players.length

  const player = v.players.get(where.player ?? '')
  const match = v.matches.get(where.match ?? '')
  if (player) {
    const s = v.board.get(player.id)
    const last = v.history.get(player.id)?.at(-1)

    const rank = s ? '#' + s.rank : '—'
    const legend = legendTitle(player.legend)
    const sub = last ? playerMatch(last, player.id, v.players) : 'No matches published'
    return {
      ...base,
      kind: 'player' as const,
      title: player.name + ' — ' + tournament,
      description: [
        s ? 'Rank ' + rank + ' of ' + v.board.size : 'Unranked',
        s && record(s),
        s && s.points + ' pts',
        legend,
        s && 'After R' + v.standings!.number,
      ]
        .filter(Boolean)
        .join(' · '),
      player,
      rank,
      field: v.board.size,
      legend,
      record: record(s),
      points: s?.points,
      after: v.standings?.number,
      sub,
    }
  }
  if (match) {
    const side = (p: Player) => ({
      player: p,
      standing:
        v.rounds.get(match.round)?.standings.find((s) => s.playerId === p.id) ??
        event.rounds
          .findLast((r) => r.number < match.round && r.standings.length)
          ?.standings.find((s) => s.playerId === p.id),
    })
    const a = side(v.players.get(match.a)!)
    const b = match.b ? side(v.players.get(match.b)!) : null
    const state = matchState(match, v.rounds.get(match.round))
    const result = score(match)
    const detail = 'Round ' + match.round + ' · ' + table(match)
    return {
      ...base,
      kind: 'match' as const,
      title: a.player.name + (b ? ' vs ' + b.player.name : '') + ' — ' + detail,
      description: [
        state,
        b && result !== 'vs' && result,
        legendTitle(a.player.legend),
        b && legendTitle(b.player.legend),
      ]
        .filter(Boolean)
        .join(' · '),
      a,
      b,
      result,
      state,
      detail,
      winner: match.result,
    }
  }

  if (tab === 'Legends' || (!current && !player)) {
    const book = v.legends()
    const { left, right } = selection(book, where.legend, where.vs)
    const pair = left && right && (where.legend || where.vs)
    const heading = pair
      ? legendName(left.code) + ' vs ' + legendName(right.code)
      : 'Highest win rates'
    const rows = (
      pair
        ? [left, right]
        : rankLegends(book)
            .filter((row) => played(row) > 0)
            .slice(0, 3)
    ).map((row) => ({
      code: row.code,
      players: row.players.size,
      rate: rateLabel(row),
      record: record(row),
    }))
    const odds = pair ? estimate(book, left.code, right.code) : null
    const note = odds
      ? 'Legend estimate   ' +
        odds.left +
        '% – ' +
        odds.right +
        '%   ·   ' +
        odds.meetings +
        ' decisive meetings'
      : book.fieldSize + ' players · ' + book.reported + ' matches'
    return {
      ...base,
      kind: 'legends' as const,
      heading,
      rows,
      note,
      title: (pair ? heading : 'Highest legend win rates') + ' — ' + tournament,
      description: [
        ...rows.map(
          (row) =>
            legendName(row.code) +
            ' · ' +
            row.players +
            (row.players === 1 ? ' player · ' : ' players · ') +
            row.rate +
            ' WR',
        ),
        note,
      ].join(' / '),
    }
  }
  if (tab === 'Prizes' && where.prizes === 'draft') return draftPreview
  if (tab === 'Standings' || tab === 'Prizes') {
    const r = where.round ? v.rounds.get(where.round) : v.standings
    const standings = r?.standings ?? []
    const leaders = standings
      .slice(0, 3)
      .map((s) => ({ player: v.players.get(s.playerId)!, standing: s }))
    const after = r && standings.length ? 'After round ' + r.number : 'Pending'
    return {
      ...base,
      kind: 'standings' as const,
      section: tab,
      title: (tab === 'Prizes' ? 'Prizes · ' : 'Standings · ') + after + ' — ' + tournament,
      description:
        leaders
          .map(
            ({ player, standing: s }) => '#' + s.rank + ' ' + player.name + ' (' + record(s) + ')',
          )
          .join(' · ') || 'Awaiting official standings',
      after,
      leaders,
      field: standings.length,
    }
  }
  if (tab === 'Bracket' && current) {
    const swiss = v.info.swiss ?? 12
    const cut = event.matches.filter((m) => m.round > swiss)
    const final = cut.find((m) => m.round === swiss + 3)
    const champion =
      final && (final.result === 'a' || final.result === 'b')
        ? v.players.get(final[final.result] ?? '')
        : null
    const winners = cut.filter((m) => m.result === 'a' || m.result === 'b').length
    const leaders = event.rounds.findLast((r) => r.stage < 3 && r.standings.length)
    const title = champion
      ? v.info.id === NA
        ? 'NA champion'
        : 'Champion'
      : cut.length
        ? stageLabel(event, current.number)
        : 'Top 8 bracket'
    const subtitle = champion
      ? champion.name
      : cut.length
        ? winners + ' of 7 matches decided'
        : leaders
          ? 'Seed preview after round ' + leaders.number
          : 'Awaiting Swiss standings'
    const entries = leaders?.standings.slice(0, 8).map((s) => v.players.get(s.playerId)!) ?? []
    return {
      ...base,
      kind: 'bracket' as const,
      title: title + ' — ' + tournament,
      description: subtitle + (cut.length ? '' : ' · Official pairings after round ' + swiss),
      heading: title,
      subtitle,
      champion,
      entries,
      winners,
      published: !!cut.length,
    }
  }
  if (tab === 'Schedule') {
    const days = ['Day 1 Swiss', 'Day 2 Swiss', 'Top 8'].map((name, i) => {
      const rounds = event.rounds.filter((r) => r.stage === i + 1)
      const n = rounds.filter((r) => r.status === 'FINALIZED').length
      const max = i === 2 ? 3 : 6
      const latest = rounds.at(-1)
      const status =
        n === max
          ? 'Complete'
          : latest && latest.status !== 'FINALIZED'
            ? label(latest)
            : n
              ? n + ' of ' + max + ' complete'
              : 'Upcoming'
      return { name, date: 'Dec ' + (11 + i), status, n, max }
    })
    return {
      ...base,
      kind: 'schedule' as const,
      title: 'Schedule — ' + tournament,
      description:
        'Dec 11–13 · Las Vegas · ' + days.map((d) => d.name + ' · ' + d.status).join('  /  '),
      days,
    }
  }
  if (tab === 'Players' || tab === 'Following') {
    const following = tab === 'Following'
    return {
      ...base,
      kind: 'players' as const,
      title: tab + ' — ' + tournament,
      description:
        count +
        ' entrants · ' +
        active +
        ' active · ' +
        (following
          ? 'Follows are private to each device.'
          : 'Search by player, Riot ID or legend.'),
      heading: following ? 'Follow players' : 'Player directory',
      count,
      active,
      following,
      dropped: event.players.filter((p) => p.status === 'DROPPED').length,
    }
  }
  if (!round) throw Error('Round not found')
  const stats = progress(currentMatches)
  const state = round.status === 'FINALIZED' ? 'Final' : isPlaying(round.status) ? 'Live' : 'Paired'
  const title =
    label(round) + ' · ' + (round.stage === 3 ? 'Playoffs' : stageLabel(event, round.number))
  return {
    ...base,
    kind: 'round' as const,
    title: title + ' — ' + tournament,
    description:
      state +
      ' · ' +
      stats.reported +
      ' of ' +
      stats.total +
      ' tables reported · ' +
      stats.left +
      ' remaining' +
      (stats.byes ? ' · ' + stats.byes + ' bye' + (stats.byes === 1 ? '' : 's') : ''),
    heading: label(round),
    stage: round.stage === 3 ? 'Playoffs' : stageLabel(event, round.number),
    stats,
    state,
    players: currentMatches.length + stats.total,
  }
}
export type Preview = ReturnType<typeof preview>
