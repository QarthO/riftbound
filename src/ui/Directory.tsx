import { useUpdateState } from '../updates'
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  ChevronDown,
  ChevronRight,
  Star,
} from 'lucide-react'
import { Filter } from './Filter'
import { lookupLegend } from '../legend-data'
import { legendName } from '../legends'
import {
  currentMatch,
  dayTwoPoints,
  progress,
  pct,
  record,
  table,
  type View,
} from '../presentation'
import {
  CurrentMatch,
  Empty,
  Identity,
  includes,
  PlayerStatus,
  RankChange,
  SearchBox,
  StarButton,
} from './shared'
import type { Standing } from '../model'
const columns = [
  ['rank', 'Rank'],
  ['points', 'Pts'],
  ['omw', 'OMW'],
  ['gw', 'GW'],
  ['ogw', 'OGW'],
] as const
type Sort = (typeof columns)[number][0] | 'change'
const isTieStat = (key: Sort) => key === 'omw' || key === 'gw' || key === 'ogw'
export function Directory({
  v,
  tab,
  round,
}: {
  v: View
  tab: 'Players' | 'Standings' | 'Following'
  round?: number
}) {
  const [search, set] = useUpdateState('search', '')
  const [status, choose] = useUpdateState('status', '')
  const [cut, setCut] = useUpdateState('dayTwoCut', '')
  const [champ, filter] = useUpdateState('champ', '')
  const [sort, order] = useUpdateState<Sort>('sort', 'rank')
  const [desc, reverse] = useUpdateState('desc', false)
  const [showTies, setShowTies] = useUpdateState('showTies', false)
  const [limit, more] = useUpdateState('limit', 60)
  const board = tab === 'Standings',
    saved = tab === 'Following'
  const published = v.event.rounds.filter((r) => r.standings.length)
  const current = (board && published.find((r) => r.number === round)) || v.standings
  const pending = v.latest && v.latest.stage !== 3 && !v.latest.standings.length ? v.latest : null
  const stats = progress(v.event.matches.filter((m) => m.round === pending?.number))
  const results = current ? v.boards.get(current.number)! : v.board
  const roster = v.event.players.filter((p) => !saved || v.saved.has(p.id))
  const heroes = new Map(roster.map((p) => [legendName(p.legend), p.legend]))
  const statuses = new Set(roster.map(v.playerStatus))
  const showCut = board && current && current.number >= 6 && v.dayTwo.size > 0
  const outcomes = ['Advanced', 'Eliminated'] as const
  const showCounts = showCut && current.number === 6
  const list = roster
    .filter(
      (p) =>
        includes(p, search) &&
        (!status || v.playerStatus(p) === status) &&
        (!showCounts || !cut || v.dayTwo.get(p.id) === cut) &&
        (!champ || legendName(p.legend) === champ) &&
        (!board || results.has(p.id)),
    )
    .sort((a, b) => {
      if (!board) return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
      const A = results.get(a.id)!,
        B = results.get(b.id)!
      const left = A[sort],
        right = B[sort]
      if (left == null || right == null)
        return Number(left == null) - Number(right == null) || A.rank - B.rank
      return (left - right) * (desc ? -1 : 1) || A.rank - B.rank
    })
  function heading(key: Sort, text: string) {
    const Icon = key !== sort ? ChevronsUpDown : desc ? ArrowDown : ArrowUp
    return (
      <th
        className={isTieStat(key) ? 'tieStat' : undefined}
        data-stat={text}
        aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'}
        key={key}
      >
        <button
          onClick={() => {
            order(key)
            reverse(key === sort ? !desc : key !== 'rank')
          }}
        >
          {text}
          <Icon size={13} />
        </button>
      </th>
    )
  }
  function value(s: Standing, key: Exclude<Sort, 'change'>) {
    return (
      <td
        key={key}
        data-stat={key.toUpperCase()}
        className={
          key === 'rank' && s.rank <= 8 ? 'topRank' : isTieStat(key) ? 'tieStat' : undefined
        }
      >
        {key === 'rank' || key === 'points' ? s[key] : pct(s[key])}
      </td>
    )
  }
  if (saved && !roster.length)
    return (
      <div className="empty followEmpty">
        <Star size={34} color="var(--gold)" />
        <h2>Follow your players</h2>
        <p>
          Star players to pin their matches here and on the live scoreboard. Your picks stay on this
          device.
        </p>
        <button className="goldButton" onClick={() => v.navigate('Players')}>
          Browse players <ArrowRight size={16} />
        </button>
      </div>
    )
  const empty = (
    <Empty>
      {board && !current ? (
        'Standings will appear once the first round is final.'
      ) : (
        <button
          onClick={() => {
            choose('')
            setCut('')
            set('')
            filter('')
          }}
        >
          No players found. Clear filters
        </button>
      )}
    </Empty>
  )
  return (
    <section className={board && showTies ? 'showTies' : undefined}>
      <div className="dirTitle">
        <h2>
          {tab} <small>{list.length}</small>
        </h2>
        {!board && (
          <span>{roster.filter((p) => v.playerStatus(p) === 'ACTIVE').length} active</span>
        )}
        {board && current && <span>Official through round {current.number}</span>}
      </div>
      <div className="filterbar directory">
        <SearchBox value={search} set={set} label="Search players, tags and legends" />
        <Filter
          label="legends"
          value={champ}
          onChange={filter}
          active={!!champ}
          className="legendFilter"
          options={[
            { value: '', label: 'All legends', short: 'Legends' },
            ...Array.from(heroes.keys())
              .sort()
              .map((label) => {
                const legend = heroes.get(label) ?? undefined
                return { value: label, label, legend, detail: lookupLegend(legend ?? null)?.title }
              }),
          ]}
        />
        {board ? (
          current && (
            <Filter
              label="rounds"
              value={String(current.number)}
              onChange={(n) => v.openRound(Number(n))}
              active={current !== v.standings}
              options={published.map((r) => ({
                value: String(r.number),
                label: 'After round ' + r.number,
                short: 'R' + r.number,
                detail: r === v.standings ? 'Latest standings' : undefined,
              }))}
            />
          )
        ) : (
          <Filter
            label="player status"
            value={status}
            onChange={choose}
            active={!!status}
            options={[
              { value: '', label: 'All players', short: 'Status' },
              ...Array.from(statuses)
                .sort()
                .map((s) => ({ value: s, label: s[0] + s.slice(1).toLowerCase() })),
            ]}
          />
        )}
      </div>
      {board && (
        <>
          {pending && (
            <div className="pending" role="status">
              <span>
                Round {pending.number} standings pending
                {stats.total > 0 &&
                  ' · ' + stats.reported + ' of ' + stats.total + ' tables reported'}
              </span>
              <button onClick={() => v.navigate('Matches')}>
                View scores <ArrowRight size={14} />
              </button>
            </div>
          )}
          {showCounts && (
            <div className="cutSummary" role="group" aria-label="Day 2 qualification">
              <span>Day 2 cut · {dayTwoPoints} pts</span>
              {outcomes.map((outcome) => (
                <button
                  key={outcome}
                  data-cut={outcome}
                  aria-pressed={cut === outcome}
                  onClick={() => setCut(cut === outcome ? '' : outcome)}
                >
                  {[...v.dayTwo.values()].filter((value) => value === outcome).length}{' '}
                  {outcome.toLowerCase()}
                </button>
              ))}
            </div>
          )}
          <button
            className="tiesToggle"
            aria-expanded={showTies}
            onClick={() => setShowTies(!showTies)}
          >
            {showTies ? 'Hide tiebreakers' : 'Show tiebreakers'}
            {!showTies && isTieStat(sort) && ' · Sorted by ' + sort.toUpperCase()}
            <ChevronDown size={14} />
          </button>
          <p className="explain standingsKey">
            OMW is opponents’ match win rate, GW is game win rate, and OGW is opponents’ game win
            rate.
          </p>
        </>
      )}
      {board ? (
        <div className="sheet board">
          <table>
            <colgroup>
              <col className="rankCol" />
              <col className="changeCol" />
              <col />
              <col className="recordCol" />
              <col className="pointsCol" />
              <col className="rateCol" span={3} />
              <col className="starCol" />
            </colgroup>
            <thead>
              <tr>
                {heading('rank', 'Rank')}
                {heading('change', 'Change')}
                <th>Player</th>
                <th>Record</th>
                {columns.slice(1).map(([k, t]) => heading(k, t))}
                <th aria-label="Follow" />
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((p) => {
                const s = results.get(p.id)!
                const outcome = showCut ? v.dayTwo.get(p.id) : undefined
                return (
                  <tr key={p.id} onClick={() => v.openPlayer(p.id)}>
                    {value(s, 'rank')}
                    <td>
                      {s.change == null ? (
                        <span className="muted" title="No previous rank">
                          —
                        </span>
                      ) : (
                        <RankChange standing={s} />
                      )}
                    </td>
                    <td>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          v.openPlayer(p.id)
                        }}
                      >
                        <Identity p={p} />
                      </button>
                    </td>
                    <td>
                      {record(s)}
                      {outcome && (
                        <small
                          className="cutLabel"
                          data-cut={outcome}
                          title="Day 2 qualification after round 6"
                        >
                          {outcome === 'Advanced' ? 'Day 2' : outcome}
                        </small>
                      )}
                    </td>
                    {columns.slice(1).map(([key]) => value(s, key))}
                    <td onClick={(e) => e.stopPropagation()}>
                      <StarButton v={v} p={p} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!list.length && empty}
        </div>
      ) : !list.length ? (
        empty
      ) : (
        <div className="grid">
          {list.slice(0, limit).map((p) => {
            const live = currentMatch(v, p)
            const m = v.history.get(p.id)?.at(-1),
              s = v.latestByPlayer.get(p.id)
            const other = m?.b ? v.players.get(m.a === p.id ? m.b : m.a) : null
            return (
              <article className="sheet person" key={p.id}>
                <div>
                  <button className="bio" onClick={() => v.openPlayer(p.id)}>
                    <Identity
                      size={46}
                      p={p}
                      detail={legendName(p.legend) + (p.tag ? ' · #' + p.tag : '')}
                    />
                  </button>
                  <StarButton v={v} p={p} />
                </div>
                <button className="metrics" onClick={() => v.openPlayer(p.id)}>
                  <b>{s ? '#' + s.rank : 'Unranked'}</b>
                  <span>{record(s)}</span>
                  <span>{s?.points ?? 0} pts</span>
                  <PlayerStatus v={v} p={p} />
                </button>
                {live ? (
                  <CurrentMatch v={v} p={p} m={live} compact />
                ) : m ? (
                  <button className="last" onClick={() => v.openMatch(m.id)}>
                    <span>
                      R{m.round} · {table(m)} {other ? ' vs ' + other.name : ''}
                    </span>
                    <b>
                      {m.result
                        ? m.result === 'draw'
                          ? 'Draw'
                          : m.result === 'bye'
                            ? 'Bye'
                            : m.result === (m.a === p.id ? 'a' : 'b')
                              ? 'Win'
                              : 'Loss'
                        : 'Paired'}
                    </b>
                    <ChevronRight size={14} />
                  </button>
                ) : (
                  <button className="last" onClick={() => v.openPlayer(p.id)}>
                    No matches yet
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}
      {limit < list.length && (
        <button className="more" onClick={() => more(limit + 60)}>
          Show more players ({list.length - limit} left) <ChevronDown size={15} />
        </button>
      )}
    </section>
  )
}
