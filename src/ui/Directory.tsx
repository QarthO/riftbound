import { useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, Star } from 'lucide-react'
import { legendName } from '../legends'
import { pct, record, table, type View } from '../presentation'
import { Empty, Identity, includes, SearchBox, StarButton } from './shared'
import type { Standing } from '../model'
const columns = [
  ['rank', 'Rank'],
  ['points', 'Pts'],
  ['omw', 'OMW'],
  ['gw', 'GW'],
  ['ogw', 'OGW'],
] as const
type Sort = (typeof columns)[number][0]
export function Directory({
  v,
  tab,
  round,
}: {
  v: View
  tab: 'Players' | 'Standings' | 'Following'
  round?: number
}) {
  const [search, set] = useState('')
  const [status, choose] = useState('')
  const [champ, filter] = useState('')
  const [sort, order] = useState<Sort>('rank')
  const [desc, reverse] = useState(false)
  const [limit, more] = useState(60)
  const board = tab === 'Standings',
    saved = tab === 'Following'
  const current = board && round ? v.rounds.get(round) : v.standings
  const results = new Map(current?.standings.map((s) => [s.playerId, s]))
  const roster = v.event.players.filter((p) => !saved || v.saved.has(p.id))
  const heroes = Array.from(
    new Set(roster.filter((p) => p.legend).map((p) => legendName(p.legend))),
  ).sort()
  const list = roster
    .filter(
      (p) =>
        includes(p, search) &&
        (!status || p.status === status) &&
        (!champ || legendName(p.legend) === champ) &&
        (!board || results.has(p.id)),
    )
    .sort((a, b) => {
      if (!board) return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
      const A = results.get(a.id)!,
        B = results.get(b.id)!
      return (A[sort] - B[sort]) * (desc ? -1 : 1) || A.rank - B.rank
    })
  function heading(key: Sort, text: string) {
    return (
      <th aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'} key={key}>
        <button
          onClick={() => {
            order(key)
            reverse(key === sort ? !desc : key !== 'rank')
          }}
        >
          {text} {key === sort && (desc ? '↓' : '↑')}
        </button>
      </th>
    )
  }
  function value(s: Standing, key: Sort) {
    return <td key={key}>{key === 'rank' || key === 'points' ? s[key] : pct(s[key])}</td>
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
  return (
    <section>
      <div className="dirTitle">
        <h2>
          {tab} <small>{list.length}</small>
        </h2>
        {board && current ? (
          <select
            aria-label="Standings after round"
            value={current.number}
            onChange={(e) => v.openRound(Number(e.target.value))}
          >
            {v.event.rounds
              .filter((r) => r.standings.length)
              .map((r) => (
                <option key={r.number} value={r.number}>
                  After round {r.number}
                </option>
              ))}
          </select>
        ) : (
          !board && <span>{roster.filter((p) => p.status === 'ACTIVE').length} active</span>
        )}
      </div>
      <div className="filterbar directory">
        <SearchBox value={search} set={set} label="Search players, tags and legends" />
        <select
          value={champ}
          aria-label="Filter by legend"
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All legends</option>
          {heroes.map((h) => (
            <option key={h}>{h}</option>
          ))}
        </select>
        {!board && (
          <select
            aria-label="Player status"
            value={status}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All players</option>
            {Array.from(new Set(roster.map((p) => p.status))).map((s) => (
              <option key={s} value={s}>
                {s[0] + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        )}
      </div>
      {board && (
        <p className="explain">
          Official round results · OMW is opponents’ match win rate, GW is game win rate, and OGW is
          opponents’ game win rate.
        </p>
      )}
      {!list.length ? (
        <Empty>
          {board && !current ? (
            'Standings will appear once the first round is final.'
          ) : (
            <button
              onClick={() => {
                choose('')
                set('')
                filter('')
              }}
            >
              No players found. Clear filters
            </button>
          )}
        </Empty>
      ) : board ? (
        <div className="sheet board">
          <table>
            <thead>
              <tr>
                {heading('rank', 'Rank')}
                <th>Player</th>
                <th>Record</th>
                {columns.slice(1).map(([k, t]) => heading(k, t))}
                <th aria-label="Follow" />
              </tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map((p) => {
                const s = results.get(p.id)!
                return (
                  <tr key={p.id} onClick={() => v.openPlayer(p.id)}>
                    {value(s, 'rank')}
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
                    <td>{record(s)}</td>
                    {columns.slice(1).map(([key]) => value(s, key))}
                    <td onClick={(e) => e.stopPropagation()}>
                      <StarButton v={v} p={p} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid">
          {list.slice(0, limit).map((p) => {
            const m = v.history.get(p.id)?.at(-1),
              s = results.get(p.id)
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
                  {p.status !== 'ACTIVE' && <small>{p.status.toLowerCase()}</small>}
                </button>
                {m ? (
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
                            : (m.result === 'a') === (m.a === p.id)
                              ? 'Win'
                              : 'Loss'
                        : v.rounds.get(m.round)?.status === 'IN_PROGRESS'
                          ? 'Live'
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
