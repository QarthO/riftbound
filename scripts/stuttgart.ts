// One-time import of the completed European Regional, which predates Riot's event finder.
// Store only public aliases, Legend IDs, results and standings, never user profiles.
import { writeFileSync, readFileSync } from 'node:fs'
import { draftPicks } from '../src/draft'
import { legendTitle } from '../src/legends'
import type { Tournament, Match, Player, Standing } from '../src/model'
import { featured, EU } from '../src/events'

const ids = [
  1570555, 1570556, 1570557, 1570558, 1570559, 1570560, 1571090, 1571091, 1571092, 1571093, 1571094,
  1571095, 1573081, 1573082, 1573083,
]
const idsByTitle = new Map(draftPicks.map(({ code }) => [legendTitle(code), code]))
const players = new Map<string, Player>()
const event: Tournament = {
  info: featured[EU],
  status: 'COMPLETED',
  matches: [],
  players: [],
  rounds: [],
  updatedAt: '',
}
for (const [i, id] of ids.entries()) {
  const number = i + 1
  async function rows(kind: string) {
    const url =
      'https://api.cloudflare.riftbound.uvsgames.com/hydraproxy/api/v2/tournament-rounds/' +
      id +
      '/' +
      kind +
      '/paginated/?page_size=400'
    const page = process.argv[2]
      ? JSON.parse(readFileSync(process.argv[2] + '/eu-' + number + '-' + kind, 'utf8'))
      : await (await fetch(url)).json()
    if (!page.results.length || page.next || page.count !== page.results.length)
      throw Error('Incomplete public data')
    return page.results
  }
  const standings: Standing[] = []
  if (i < 12)
    for (const s of await rows('standings')) {
      const p = s.user_event_status
      const playerId = 'eu-' + p.id
      const legend = p.deck_defining_card?.name
      if (legend && !idsByTitle.has(legend)) throw Error(legend)
      players.set(playerId, {
        id: playerId,
        name: p.best_identifier.trim().replace(/\s+/g, ' '),
        tag: '',
        legend: idsByTitle.get(legend) ?? null,
        status: p.registration_status,
      })
      const [wins, losses, draws] = s.match_record.split('-').map(Number)
      standings.push({
        playerId,
        rank: s.rank,
        points: s.match_points,
        wins,
        losses,
        draws,
        omw: s.opponent_match_win_percentage,
        gw: s.game_win_percentage,
        ogw: s.opponent_game_win_percentage,
      })
    }
  const matches = await rows('matches')
  for (const m of matches) {
    const [first, second] = m.player_match_relationships
    const a = 'eu-' + first.user_event_status.id,
      b = second ? 'eu-' + second.user_event_status.id : null
    if (!players.has(a) || (b && !players.has(b))) throw Error('Unknown player ' + a + ' ' + b)
    const result: Match['result'] = m.match_is_loss
      ? 'double-loss'
      : m.match_is_bye
        ? 'bye'
        : m.match_is_intentional_draw || m.match_is_unintentional_draw
          ? 'draw'
          : first.player.id === m.winning_player
            ? 'a'
            : 'b'
    const [scoreA, scoreB] =
      result === 'b'
        ? [m.games_won_by_loser, m.games_won_by_winner]
        : [m.games_won_by_winner, m.games_won_by_loser]
    event.matches.push({
      id: 'eu-' + m.id,
      round: number,
      table: m.table_number > 0 ? m.table_number : null,
      a,
      b,
      result,
      scoreA: scoreA ?? 0,
      scoreB: scoreB ?? 0,
      games: [],
    })
    if (m.updated_at > event.updatedAt) event.updatedAt = m.updated_at
  }
  event.rounds.push({
    number,
    stage: i < 6 ? 1 : i < 12 ? 2 : 3,
    status: 'FINALIZED',
    duration: 0,
    standings: standings.sort((a, b) => a.rank - b.rank),
    startedAt: matches.map((m: { created_at: string }) => m.created_at).sort()[0],
  })
}
event.players = [...players.values()]
// Connect the actual semifinalists to their quarterfinals.
function place(m: Match, slot: number) {
  m.slot = 'r' + (m.round - 12) + '_m' + slot
  if (m.round > 13)
    for (const [i, p] of [m.a, m.b].entries())
      place(
        event.matches.find((x) => x.round === m.round - 1 && (x.a === p || x.b === p))!,
        slot * 2 - 1 + i,
      )
}
place(event.matches.at(-1)!, 1)
console.log(event.players.length, event.matches.length, event.updatedAt)
writeFileSync('src/server/stuttgart.json', JSON.stringify(event) + '\n')
