import { EU } from '../events'
import { setImmediate } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import { disqualified, type Match, type Tournament } from '../model'
import { estimate, legendStats, type LegendBook } from '../legend-stats'
import { dayTwoPoints } from '../presentation'
import { bestLegend, payout, type Chances, type Forecast } from '../prizes'

function randomSource() {
  let seed = 0x533a1b
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
}

// Convert decisive best-of-three match odds into game odds for unfinished tables.
function gameRate(p: number) {
  let lo = 0,
    hi = 1
  for (let i = 0; i < 16; i++) {
    const x = (lo + hi) / 2
    if (x * x * (3 - 2 * x) < p) lo = x
    else hi = x
  }
  return (lo + hi) / 2
}

function playoffFloor(event: Tournament, id: string) {
  let floor = 0
  for (const m of event.matches) {
    if (m.round < 13 || (m.a !== id && m.b !== id)) continue
    const won = m.result === 'a' || m.result === 'bye' ? m.a === id : m.result === 'b' && m.b === id
    floor = Math.max(floor, payout(2 ** (16 - m.round - Number(won))))
  }
  return floor
}

export async function simulate(
  event: Tournament,
  sampleCount = 5000,
  history?: LegendBook,
): Promise<Forecast | undefined> {
  const complete = event.rounds.filter(
    (r) => r.number <= 12 && r.standings.length && ['FINALIZED', 'COMPLETED'].includes(r.status),
  )
  const cut = complete.find((r) => r.number === 6)
  const board = complete.at(-1)
  if (!board || !cut) return
  const entries = new Map(event.players.map((p) => [p.id, p]))
  const qualified = new Set(
    cut.standings
      .filter((s) => s.points >= dayTwoPoints && !disqualified(entries.get(s.playerId)))
      .map((s) => s.playerId),
  )
  const field = board.standings
    .filter((s) => qualified.has(s.playerId))
    .sort((a, b) => a.rank - b.rank)
  // Do not invent standings for missing entrants in a partial update.
  const archivedEU = event.info?.id === EU && event.status === 'COMPLETED' && board.number === 12
  if (!field.length || (!archivedEU && field.length !== qualified.size)) return
  const round = board.number,
    final = round === 12
  const reset = round > 6 && field.every((s) => s.wins + s.losses + s.draws <= round - 6)
  const start = reset ? 7 : 1
  const n = field.length
  const index = new Map(field.map((s, i) => [s.playerId, i]))
  const people = field.map((s) => entries.get(s.playerId))
  const ids = field.map((_, i) => i)
  const legends = people.map((p) => bestLegend(p?.legend ?? null))
  const groups = new Map<string, number[]>()
  legends.forEach((code, i) => {
    if (!code) return
    if (!groups.has(code)) groups.set(code, [])
    groups.get(code)!.push(i)
  })
  const remaining = event.matches.filter((m) => m.round > round && m.round <= 12)
  const pairings = Array.from({ length: 13 }, (_, r) => remaining.filter((m) => m.round === r))
  const live = remaining.length ? Math.max(...remaining.map((m) => m.round)) : null
  const points = field.map((s) => s.points)
  const ceiling = points.map((p, i) => p + (people[i]?.status === 'DROPPED' ? 0 : 3 * (12 - round)))
  for (const m of remaining) {
    for (const side of ['a', 'b'] as const) {
      const i = index.get(m[side] ?? '')
      if (i === undefined) continue
      const gain = m.result === side || m.result === 'bye' ? 3 : m.result === 'draw' ? 1 : 0
      points[i] += gain
      if (people[i]?.status === 'DROPPED') ceiling[i] += m.result ? gain : 3
      else if (m.result) ceiling[i] += gain - 3
    }
  }
  const forecast: Chances[] = field.map((s, i) => {
    const group = groups.get(legends[i] ?? '')
    const worst = final ? s.rank : ceiling.filter((max) => max >= points[i]).length
    return {
      rank: s.rank,
      top8: 0,
      top58: 0,
      cash: 0,
      worst,
      minimum: Math.max(payout(worst <= 8 ? 8 : worst), playoffFloor(event, s.playerId)),
      best: group ? 0 : null,
      legendRank: group ? group.indexOf(i) + 1 : null,
      field: group?.length ?? 0,
    }
  })
  const record = (order: number[]) => {
    for (let r = 0; r < Math.min(64, n); r++) {
      const item = forecast[order[r]]
      item.cash++
      if (r < 58) item.top58++
      if (r < 8) item.top8++
    }
    const seen = new Set<string>()
    for (const i of order) {
      const code = legends[i]
      if (code && !seen.has(code)) {
        forecast[i].best = forecast[i].best! + 1
        seen.add(code)
      }
    }
  }
  if (final) {
    for (const c of forecast) {
      c.top8 = Number(c.rank <= 8)
      c.top58 = Number(c.rank <= 58)
      c.cash = Number(c.rank <= 64)
      if (c.best !== null) c.best = Number(c.legendRank === 1)
    }
  } else {
    const random = randomSource()
    const swiss = event.matches.filter((m) => m.round <= 12)
    const finished = swiss.filter((m) => m.b && m.result)
    const draw = finished.filter((m) => m.result === 'draw').length / Math.max(finished.length, 1)
    const book = history ?? legendStats(event, entries, 13)
    const rates = people.map((a) =>
      people.map((b) =>
        gameRate((estimate(book, a?.legend ?? null, b?.legend ?? null)?.left ?? 50) / 100),
      ),
    )
    const met = new Uint8Array(n * n)
    const bye = new Uint8Array(n)
    const prior = ids.map(() => [] as number[])
    const matches = field.map((s) => s.wins + s.losses + s.draws)
    const gameCount = ids.map(() => 0)
    for (const m of swiss) {
      if (m.round > round) continue
      const a = index.get(m.a),
        b = index.get(m.b ?? '')
      if (!m.b && a !== undefined) bye[a] = 1
      if (a !== undefined && b !== undefined) met[a * n + b] = met[b * n + a] = 1
      if (m.round < start) continue
      for (const [i, j] of [
        [a, b],
        [b, a],
      ]) {
        if (i === undefined) continue
        gameCount[i] += m.games.length
        if (j !== undefined) prior[i].push(j)
      }
    }
    const faced = new Uint8Array(n * n)
    const byes = new Uint8Array(n)
    const opp = ids.map(() => [] as number[])
    const score = new Float64Array(n),
      wins = new Float64Array(n),
      games = new Float64Array(n)
    const count = new Float64Array(n),
      mw = new Float64Array(n),
      gw = new Float64Array(n)
    const omw = new Float64Array(n),
      ogw = new Float64Array(n),
      lots = new Float64Array(n)
    const originalMW = field.map((s, i) => Math.max(0.33, s.points / (3 * matches[i] || 1)))
    const originalGW = field.map((s) => Math.max(0.33, s.gw))
    const eligible = ids.filter((i) => people[i]?.status !== 'DROPPED')
    function play(a: number, b: number | undefined, known?: Match) {
      count[a]++
      if (b === undefined) {
        score[a] += 3
        games[a] += 2
        wins[a] += 2
        byes[a] = 1
        return
      }
      count[b]++
      faced[a * n + b] = faced[b * n + a] = 1
      opp[a].push(b)
      opp[b].push(a)
      let x = known?.scoreA ?? 0,
        y = known?.scoreB ?? 0
      let result = known?.result
      if (!result) {
        if (x < 2 && y < 2 && random() < draw) {
          result = 'draw'
          x = y = 1
        } else {
          while (x < 2 && y < 2) {
            if (random() < rates[a][b]) x++
            else y++
          }
          result = x >= 2 ? 'a' : 'b'
        }
      }
      if (result === 'a') score[a] += 3
      if (result === 'b') score[b] += 3
      if (result === 'draw') {
        score[a]++
        score[b]++
      }
      const total = Math.max(x + y, known?.games.length ?? 0)
      games[a] += total
      games[b] += total
      wins[a] += x
      wins[b] += y
    }
    const ranking = ids.slice()
    for (let trial = 0; trial < sampleCount; trial++) {
      if (trial % 100 === 0) await setImmediate()
      faced.set(met)
      byes.set(bye)
      for (const i of ids) {
        opp[i].length = 0
        score[i] = field[i].points
        count[i] = matches[i]
        games[i] = gameCount[i]
        wins[i] = games[i] * field[i].gw
      }
      for (let r = round + 1; r <= 12; r++) {
        // Only generate pairings for unpublished rounds. Never re-pair a published table.
        if (pairings[r].length) {
          for (const m of pairings[r]) {
            const a = index.get(m.a),
              b = index.get(m.b ?? '')
            if (a !== undefined && (!m.b || b !== undefined)) play(a, b, m)
          }
          continue
        }
        const pool = eligible.slice()
        for (const i of pool) lots[i] = random()
        pool.sort((a, b) => score[a] - score[b] || lots[a] - lots[b])
        if (pool.length % 2) {
          const low = Math.max(
            0,
            pool.findIndex((i) => !byes[i]),
          )
          play(pool.splice(low, 1)[0], undefined)
        }
        while (pool.length) {
          const a = pool.pop()!
          let j = pool.length - 1
          while (j >= 0 && faced[a * n + pool[j]]) j--
          if (j < 0) j = pool.length - 1
          play(a, pool.splice(j, 1)[0])
        }
      }
      for (const i of ids) {
        mw[i] = Math.max(0.33, score[i] / (3 * count[i] || 1))
        gw[i] = games[i] ? wins[i] / games[i] : field[i].gw
      }
      // Keep official tiebreak contributions from opponents who stopped on Day 1.
      for (const i of ids) {
        const base = matches[i] - (reset ? 0 : bye[i])
        let m = field[i].omw * base,
          g = field[i].ogw * base
        for (const j of prior[i]) {
          m += mw[j] - originalMW[j]
          g += Math.max(0.33, gw[j]) - originalGW[j]
        }
        for (const j of opp[i]) {
          m += mw[j]
          g += Math.max(0.33, gw[j])
        }
        const divisor = base + opp[i].length || 1
        omw[i] = m / divisor
        ogw[i] = g / divisor
        lots[i] = random()
      }
      ranking.sort(
        (a, b) =>
          score[b] - score[a] ||
          Math.round((omw[b] - omw[a]) * 1e9) ||
          gw[b] - gw[a] ||
          ogw[b] - ogw[a] ||
          lots[a] - lots[b],
      )
      record(ranking)
    }
    for (const p of forecast) {
      p.top8 /= sampleCount
      p.top58 /= sampleCount
      p.cash /= sampleCount
      if (p.best !== null) p.best /= sampleCount
    }
  }
  return {
    players: Object.fromEntries(field.map((s, i) => [s.playerId, forecast[i]])),
    round,
    live,
    trials: final ? 0 : sampleCount,
    reset,
  }
}

// Share work across viewers, including identical scores received on later polls.
let cache: { key: string; value: Promise<Forecast | undefined> } | undefined
export function forecastFor(event: Tournament, book?: LegendBook) {
  const key = createHash('sha256')
    .update(JSON.stringify([event, book?.rows.map((row) => [row.field, [...row.opponents]])]))
    .digest('base64')
  if (cache?.key !== key) {
    cache = {
      key,
      value: simulate(event, 5000, book).catch((error) => {
        if (cache?.key === key) cache = undefined
        throw error
      }),
    }
  }
  return cache.value
}
