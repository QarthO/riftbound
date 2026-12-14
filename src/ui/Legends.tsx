import { countLabel, recordLabel } from './legend-numbers'
import { pathFor } from '../paths'
import { playerEvent, topPlayers } from '../players'
import { TopPlayers } from './TopPlayers'
import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { lookupLegend } from '../legend-data'
import { legendName, legendTitle, Portrait } from '../legends'
import {
  estimate,
  played,
  rankLegends,
  rateLabel,
  selection,
  winRate,
  type LegendStats,
} from '../legend-stats'
import { normalizeSearch, record, table, type LocationState, type View } from '../presentation'
import { useUpdateState } from '../updates'
import { Filter } from './Filter'
import { Empty, SearchBox } from './shared'
import { History } from './Scope'
import { OddsBar, OddsNote } from './LegendOdds'

function Comparison({ v, left, right }: { v: View; left: LegendStats; right: LegendStats }) {
  const options = v.legends().rows.map(({ code }) => ({
    value: code,
    legend: code,
    label: legendName(code),
    detail: lookupLegend(code)?.title,
  }))
  const h = left.opponents.get(right.code)
  const meetings = v.included
    .flatMap((s) =>
      s.matches
        .filter(
          (m) =>
            m.b &&
            m.result &&
            m.result !== 'bye' &&
            ((left.players.has(m.a) && right.players.has(m.b)) ||
              (right.players.has(m.a) && left.players.has(m.b))),
        )
        .map((m) => ({ ...m, source: s.info })),
    )
    .sort(
      (a, b) =>
        b.source.start.localeCompare(a.source.start) ||
        b.round - a.round ||
        (a.table ?? 0) - (b.table ?? 0),
    )
  const swap = () => v.compare(right.code, left.code)
  function pick(row: LegendStats, first: boolean) {
    return (
      <div className="legendPick">
        <Portrait player={{ legend: row.code }} size={76} />
        <Filter
          label={first ? 'first legend' : 'opponent'}
          value={row.code}
          options={options}
          onChange={(code) => {
            if (code === (first ? right.code : left.code)) swap()
            else v.compare(first ? code : left.code, first ? right.code : code)
          }}
        />
      </div>
    )
  }
  return (
    <section className="sheet comparison" aria-label="Legend comparison">
      <div className="legendPair">
        {pick(left, true)}
        <button className="icon" onClick={swap} aria-label="Swap legends">
          <ArrowLeftRight size={18} />
        </button>
        {pick(right, false)}
      </div>
      <OddsBar odds={estimate(v.legends(), left.code, right.code)} label="Estimated win chance" />
      <div className="compareLines">
        <div>
          <b>{countLabel(left.players.size)}</b>Players<b>{countLabel(right.players.size)}</b>
        </div>
        <div>
          <b>{recordLabel(left)}</b>W–L–D<b>{recordLabel(right)}</b>
        </div>
        <div>
          <b>{rateLabel(left)}</b>Overall win rate<b>{rateLabel(right)}</b>
        </div>
        <div>
          <b>{rateLabel(h)}</b>Head-to-head win rate
          <b>{rateLabel(right.opponents.get(left.code))}</b>
        </div>
        <div>
          <b>{countLabel(h?.wins ?? 0)}</b>Head-to-head wins
          <b>{countLabel(right.opponents.get(left.code)?.wins ?? 0)}</b>
        </div>
      </div>
      <OddsNote />
      <History v={v} left={left.code} right={right.code} />
      <details key={left.code + ':' + right.code} className="meetings">
        <summary>Head-to-head matches ({meetings.length})</summary>
        {meetings.length === 0 && <p>No results for this pair yet.</p>}
        {meetings.map((m) => {
          const first = left.players.has(m.a)
          const a = v.pool.get(first ? m.a : m.b!)!,
            b = v.pool.get(first ? m.b! : m.a)!
          return (
            <button
              key={m.source.id + m.id}
              onClick={() => {
                if (m.source.id === v.info.id) v.openMatch(m.id)
                else window.location.assign(pathFor({ event: m.source.id, match: m.id }))
              }}
              title={m.source.id === v.info.id ? table(m) : m.source.name + ' · ' + table(m)}
            >
              <small>
                {v.included.length > 1 && m.source.city.split(',')[0] + ' '}R{m.round}
              </small>
              <span>{a.name}</span>
              <b>
                {m.result === 'double-loss'
                  ? 'Both lost'
                  : m.result === 'draw'
                    ? 'Draw'
                    : first
                      ? m.scoreA + '–' + m.scoreB
                      : m.scoreB + '–' + m.scoreA}
              </b>
              <span>{b.name}</span>
              <ChevronRight size={14} />
            </button>
          )
        })}
      </details>
    </section>
  )
}

type Sort = 'players' | 'matches' | 'rate' | 'vs'
export function Legends({ v, where }: { v: View; where: LocationState }) {
  const book = v.legends()
  // Keep the opening pair stable while live scores update their records and the table.
  const [leaders] = useState(() =>
    rankLegends(book)
      .slice(0, 2)
      .map((row) => row.code),
  )
  const { left, right } =
    where.legend || where.vs ? selection(book, where.legend, where.vs) : selection(book, ...leaders)
  const [search, set] = useUpdateState('legendSearch', '')
  const [min, filter] = useUpdateState('minMatches', '0')
  const [sort, order] = useUpdateState<Sort>('legendSort', 'rate')
  const [desc, reverse] = useUpdateState('legendDesc', true)
  const panel = useRef<HTMLDivElement>(null)
  const [showPlayers, show] = useState(!!where.legend && !where.vs)
  const leadersForLegend = useMemo(
    () =>
      left && (showPlayers || !right)
        ? topPlayers(v.included.map(playerEvent), left.code, Infinity)
        : [],
    [left, right, showPlayers, v.included],
  )
  if (!left)
    return (
      <Empty>
        {v.event.matches.length
          ? 'No Legend data published for this selection.'
          : 'No results for this selection yet.'}
      </Empty>
    )
  function value(row: LegendStats) {
    if (sort === 'players') return row.players.size
    if (sort === 'matches') return played(row)
    return winRate(sort === 'rate' ? row : row.opponents.get(right?.code ?? ''))
  }
  const ranked = rankLegends(book, value, desc)
  function meetsMinimum(row: LegendStats) {
    if (min === 'vs') {
      const pair = right && row.opponents.get(right.code)
      return pair && played(pair) >= 5
    }
    return played(row) >= Number(min)
  }
  const rows = ranked
    .map((row, i) => ({ row, rank: i + 1 }))
    .filter(
      ({ row }) =>
        normalizeSearch(legendTitle(row.code)).includes(normalizeSearch(search)) &&
        meetsMinimum(row),
    )
  function heading(key: Sort, label: string) {
    const Icon = sort !== key ? ChevronsUpDown : desc ? ArrowDown : ArrowUp
    return (
      <th
        className={'legendCol-' + key}
        aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'}
      >
        <button
          onClick={() => {
            order(key)
            reverse(key === sort ? !desc : true)
          }}
        >
          {label}
          <Icon size={13} />
        </button>
      </th>
    )
  }
  function choose(row: LegendStats) {
    show(true)
    if (right) v.compare(row.code, row === right ? left.code : right.code)
    if (window.matchMedia('(max-width: 1050px)').matches)
      panel.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <section>
      <div className="dirTitle">
        <h2>
          Legends <small>{book.rows.length}</small>
        </h2>
        <span>
          {book.fieldSize} entries · {book.reported} matches
        </span>
      </div>
      <div className="legendLayout">
        <div className="legendRanks">
          <div className="filterbar">
            <SearchBox label="Search legends" value={search} set={set} />
            <Filter
              label="minimum matches"
              value={min}
              onChange={filter}
              active={min !== '0'}
              options={[
                { value: '0', label: 'All match counts', short: 'All sizes' },
                ...['10', '25', '50', '100'].map((value) => ({
                  value,
                  label: value + '+ overall matches',
                  short: value + '+',
                })),
                ...(right
                  ? [{ value: 'vs', label: '5+ vs ' + legendName(right.code), short: '5+ H2H' }]
                  : []),
              ]}
            />
          </div>
          <div className="sheet legendTable">
            <table aria-label="Legend rankings">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Legend</th>
                  {heading('players', 'Players')}
                  {heading('matches', 'Matches')}
                  <th>W–L–D</th>
                  {heading('rate', 'Win rate')}
                  {right && heading('vs', 'vs ' + legendName(right.code))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ row, rank }) => {
                  const vs = right && row.opponents.get(right.code)
                  const rate = winRate(row)
                  return (
                    <tr
                      key={row.code}
                      onClick={() => choose(row)}
                      data-side={row === left ? 'left' : row === right ? 'right' : undefined}
                    >
                      <td>{value(row) == null ? '—' : rank}</td>
                      <td>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            choose(row)
                          }}
                          aria-label={'Top players for ' + legendTitle(row.code)}
                        >
                          <Portrait player={{ legend: row.code }} size={34} />
                          <span>
                            {legendName(row.code)}
                            <small className="legendSubtitle">
                              {lookupLegend(row.code)?.title}
                            </small>
                            <small className="tinyRecord">{recordLabel(row)}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        {countLabel(row.players.size)}
                        <small>{((row.players.size * 100) / book.fieldSize).toFixed(1)}%</small>
                      </td>
                      <td>{countLabel(played(row))}</td>
                      <td>{recordLabel(row)}</td>
                      <td>
                        {rateLabel(row)}
                        {rate != null && (
                          <span className="rateTrack">
                            <i style={{ width: rate * 100 + '%' }} />
                          </span>
                        )}
                      </td>
                      {right && (
                        <td title={vs ? record(vs) + ' vs ' + legendName(right.code) : undefined}>
                          {row === right ? 'Mirror' : rateLabel(vs)}
                          {vs && (
                            <small>
                              {countLabel(played(vs))} {played(vs) === 1 ? 'match' : 'matches'}
                            </small>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!rows.length && (
              <Empty>
                <button
                  onClick={() => {
                    set('')
                    filter('0')
                  }}
                >
                  No legends found. Clear filters
                </button>
              </Empty>
            )}
          </div>
        </div>
        <div ref={panel} className="comparePanel">
          <div className="leaderTabs">
            <button aria-pressed={showPlayers || !right} onClick={() => show(true)}>
              Top players
            </button>
            {right && (
              <button aria-pressed={!showPlayers} onClick={() => show(false)}>
                Compare legends
              </button>
            )}
          </div>
          {showPlayers || !right ? (
            <div className="sheet">
              <TopPlayers saved={v.saved} code={left.code} rows={leadersForLegend} />
            </div>
          ) : (
            <Comparison v={v} left={left} right={right} />
          )}
        </div>
      </div>
    </section>
  )
}
