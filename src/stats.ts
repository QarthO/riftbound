import { dayKey } from './time'
import { legendCode, legendStats, played, winRate, rateLabel, type Tally } from './legend-stats'
import { unpackSample, type Sample } from './history'
import { legendName, legendTitle } from './legends'
import { record } from './presentation'
import { NA, EU, type EventInfo } from './events'

export type StatsSearch = {
  legend?: string
  vs?: string
  set?: string
  type?: string
  from?: string
  to?: string
}
function date(value: unknown) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return
  const ms = Date.parse(value)
  if (Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value) return value
}
export function statsSearch(raw: Record<string, unknown>): StatsSearch {
  const code = (x: unknown) =>
    typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? legendCode(x) : undefined
  const legend = code(raw.legend),
    vs = code(raw.vs)
  return {
    legend,
    vs: legend && vs !== legend ? vs : undefined,
    set: typeof raw.set === 'string' && /^[A-Za-z ]{1,40}$/.test(raw.set) ? raw.set : undefined,
    type: typeof raw.type === 'string' && /^[A-Z_]{1,45}$/.test(raw.type) ? raw.type : undefined,
    from: date(raw.from),
    to: date(raw.to),
  }
}
export function statsSubject({ legend, vs }: StatsSearch) {
  return legend ? legendTitle(legend) + (vs ? ' vs ' + legendTitle(vs) : '') : 'Legend stats'
}
export function statsUrl(search: StatsSearch) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) if (value) params.set(key, value)
  return '/stats' + (params.size ? '?' + params : '')
}

type Result = Tally & { code: string; entries: number; opponents: [string, Tally][] }
export type StatsEvent = {
  info: Pick<EventInfo, 'id' | 'name' | 'start' | 'pool' | 'type' | 'city'>
  field: number
  matches: number
  rows: Result[]
}
export type StatsFeed = { events: StatsEvent[]; stale: boolean; revision: string }

// Only aggregate counts leave the server. Reuse the event view's definitions of
// entries, reprints, byes, mirror matches and double losses.
export function eventStats(s: Sample): StatsEvent | null {
  const { id, name, start, city, pool, type, format, team, listed } = s.info
  if ((id !== NA && id !== EU && !listed) || format !== 'CONSTRUCTED' || team) return null
  const event = unpackSample(s)
  const book = legendStats(event, event.players)
  if (!book.rows.some((row) => played(row))) return null
  return {
    info: { id, name, start, city, pool, type },
    field: book.fieldSize,
    matches: book.reported,
    rows: book.rows.map(({ code, players, wins, losses, draws, doubleLosses, opponents }) => ({
      code,
      entries: players.size,
      wins,
      losses,
      draws,
      doubleLosses,
      opponents: [...opponents],
    })),
  }
}
function empty() {
  return { wins: 0, losses: 0, draws: 0, doubleLosses: 0 }
}
function add(target: Tally, source: Tally) {
  target.wins += source.wins
  target.losses += source.losses
  target.draws += source.draws
  target.doubleLosses += source.doubleLosses
}
export function historyStats(all: StatsEvent[], search: StatsSearch, zone = 'UTC') {
  const events = all
    .filter(({ info: t }) => {
      const day = search.from || search.to ? dayKey(t.start, zone) : ''
      return (
        (!search.set || t.pool === search.set) &&
        (!search.type || t.type === search.type) &&
        (!search.from || day >= search.from) &&
        (!search.to || day <= search.to)
      )
    })
    .sort((a, b) => a.info.start.localeCompare(b.info.start))
  const totals = new Map<
    string,
    Tally & { code: string; entries: number; opponents: Map<string, Tally> }
  >()
  let field = 0,
    matches = 0
  for (const event of events) {
    field += event.field
    matches += event.matches
    for (const row of event.rows) {
      const total = totals.get(row.code) ?? {
        ...empty(),
        code: row.code,
        entries: 0,
        opponents: new Map<string, Tally>(),
      }
      add(total, row)
      total.entries += row.entries
      for (const [code, t] of row.opponents) {
        const matchup = total.opponents.get(code) ?? empty()
        add(matchup, t)
        total.opponents.set(code, matchup)
      }
      totals.set(row.code, total)
    }
  }
  const rows = [...totals.values()].sort(
    (a, b) =>
      (winRate(b) ?? -1) - (winRate(a) ?? -1) ||
      b.entries - a.entries ||
      a.code.localeCompare(b.code),
  )
  const code = search.legend ?? rows[0]?.code
  const legend = code ? totals.get(code) : undefined
  const result = search.vs ? legend?.opponents.get(search.vs) : legend
  const history = events.flatMap((event) => {
    const row = event.rows.find((r) => r.code === code)
    if (!row) return []
    const stats = search.vs ? row.opponents.find(([c]) => c === search.vs)?.[1] : row
    return [{ event, row, stats }]
  })
  return { events, rows, field, matches, legend, code, result, history }
}
export type StatsView = ReturnType<typeof historyStats>
export function statsCard(feed: StatsFeed, search: StatsSearch) {
  const { code, result, events, history, rows } = historyStats(feed.events, search)
  const name = code
    ? legendName(code) + (search.vs ? ' vs ' + legendName(search.vs) : '')
    : 'Legend stats'
  const count = history.filter((h) => h.stats && played(h.stats)).length
  const note = [
    search.set ?? 'All sets',
    count + (count === 1 ? ' tournament' : ' tournaments'),
    search.from,
    search.to,
  ]
    .filter(Boolean)
    .join(' · ')
  const title = search.legend ? name + ' · Legend history' : 'Historical Legend stats'
  const description = search.legend
    ? result
      ? [record(result), rateLabel(result) + ' win rate', note].join(' · ')
      : 'No matching results'
    : events.length + ' tournaments · ' + rows.length + ' Legends · ' + (search.set ?? 'All sets')
  return {
    kind: 'history' as const,
    stale: feed.stale,
    title,
    description,
    name,
    note,
    code,
    record: record(result),
    rate: rateLabel(result),
    matches: result ? played(result) : 0,
  }
}

// The matchup matrix dominates the feed. Use numeric indexes and tuples on
// the wire so every filter can still run instantly against the entire history.
type Matchup = [number, number, number, number, number]
export function packStats(feed: StatsFeed) {
  const codes = [
    ...new Set(feed.events.flatMap((e) => e.rows.flatMap((r) => r.opponents.map(([c]) => c)))),
  ]
  const ids = new Map(codes.map((code, i) => [code, i]))
  return {
    ...feed,
    codes,
    events: feed.events.map((e) => ({
      ...e,
      rows: e.rows.map(({ opponents, ...row }) => ({
        ...row,
        pairs: JSON.stringify(
          opponents.map(([c, t]): Matchup => [
            ids.get(c)!,
            t.wins,
            t.losses,
            t.draws,
            t.doubleLosses,
          ]),
        ),
      })),
    })),
  }
}
export function unpackStats({ codes, events, ...feed }: ReturnType<typeof packStats>): StatsFeed {
  return {
    ...feed,
    events: events.map((e) => ({
      ...e,
      rows: e.rows.map(({ pairs, ...row }) => ({
        ...row,
        opponents: (JSON.parse(pairs) as Matchup[]).map(
          ([i, wins, losses, draws, doubleLosses]) => [
            codes[i],
            { wins, losses, draws, doubleLosses },
          ],
        ),
      })),
    })),
  }
}
