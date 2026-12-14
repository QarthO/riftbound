import { useUpdateState } from '../updates'
import { useState, useEffect } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, Clock3, Star, Trophy } from 'lucide-react'
import { legendName, Portrait } from '../legends'
import { Filter } from './Filter'
import { stageLabel, formatLabel } from '../events'
import { progress, isPlaying, table, type View } from '../presentation'
import type { Match, Player, Round } from '../model'
import { CurrentRank, Empty, includes, Leader, Result, SearchBox } from './shared'
export function Clock({ round }: { round: Round }) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  if (!round.startedAt || !round.duration || !isPlaying(round.status)) return null
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(round.startedAt) + round.duration * 60000 - now) / 1000),
  )
  return (
    <span className="clock" title="Estimated time left based on the published start and duration">
      <Clock3 size={15} />
      {!now
        ? '–:––'
        : seconds
          ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
          : 'Time called'}
    </span>
  )
}
function Side({ p, v, winner, odds }: { p?: Player; v: View; winner: boolean; odds?: number }) {
  if (!p) return <span className="side muted">No opponent</span>
  return (
    <button className={'side' + (winner ? ' winner' : '')} onClick={() => v.openPlayer(p.id)}>
      <Portrait player={p} size={40} />
      <span>
        <span className="sideName">
          <CurrentRank v={v} p={p} />
          <strong title={p.name}>
            {v.saved.has(p.id) && <Star size={12} fill="var(--gold)" color="var(--gold)" />}
            {p.name}
          </strong>
        </span>
        <small>
          {legendName(p.legend)}
          {odds != null && (
            <b className="sideOdds" title="Pre-match estimate based on legends only">
              {' '}
              · {odds}%
            </b>
          )}
        </small>
      </span>
    </button>
  )
}
export function MatchRow({ v, m }: { v: View; m: Match }) {
  const odds = !m.result ? v.matchOdds(m) : null
  const live = isPlaying(v.rounds.get(m.round)?.status) && !m.result
  return (
    <article className={'matchRow' + (live ? ' ongoing' : '')}>
      <button
        className="rowHit"
        aria-label={'View ' + table(m) + ' match'}
        onClick={() => v.openMatch(m.id)}
      />
      <div className="tableNum">
        <span>{table(m)}</span>
        <small>
          {m.result ? (
            m.result === 'double-loss' ? (
              'Double loss'
            ) : m.result === 'draw' ? (
              'Draw'
            ) : (
              'Final'
            )
          ) : live ? (
            <>
              <i />
              Live
            </>
          ) : (
            'Paired'
          )}
        </small>
      </div>
      <Side p={v.players.get(m.a)} v={v} winner={m.result === 'a'} odds={odds?.left} />
      <Result v={v} m={m} />
      <Side
        p={m.b ? v.players.get(m.b) : undefined}
        v={v}
        winner={m.result === 'b'}
        odds={odds?.right}
      />
      <ChevronRight size={16} />
    </article>
  )
}
const filters = ['All', 'Live', 'Finished', 'Following']
export function Matches({ v, round }: { v: View; round?: number }) {
  const [search, set] = useUpdateState('search', '')
  const [filter, filterBy] = useUpdateState('filter', 'All')
  const [limit, more] = useUpdateState('limit', 40)
  const current = (round ? v.rounds.get(round) : null) ?? v.latest
  if (!current) return <Empty>Pairings haven’t been announced yet.</Empty>
  const all = v.event.matches
    .filter((m) => m.round === current.number)
    .sort(
      (a, b) => (a.table ?? 999) - (b.table ?? 999) || (a.slot ?? '').localeCompare(b.slot ?? ''),
    )
  const { reported, total } = progress(all)
  const live = isPlaying(current.status)
  const shown = all.filter((m) => {
    const label = table(m).toLowerCase()
    const has =
      includes(v.players.get(m.a), search) ||
      includes(v.players.get(m.b ?? ''), search) ||
      Number(search) === m.table ||
      label === search.toLowerCase()
    return (
      has &&
      (filter === 'All' ||
        (filter === 'Finished' && !!m.result) ||
        (filter === 'Live' && !m.result && live) ||
        (filter === 'Following' && (v.saved.has(m.a) || v.saved.has(m.b ?? ''))))
    )
  })
  const pinned = all.filter((m) => v.saved.has(m.a) || v.saved.has(m.b ?? ''))
  return (
    <div className="matchLayout">
      <div className="matches">
        <div className="roundHead">
          <div className="roundTitle">
            <h2>
              <Filter
                label="rounds"
                className="roundPick"
                value={String(current.number)}
                onChange={(n) => {
                  filterBy('All')
                  if (Number(n) === v.latest?.number) v.navigate('Matches')
                  else v.openRound(Number(n))
                }}
                options={v.event.rounds.map((r) => ({
                  value: String(r.number),
                  label: 'Round ' + r.number,
                  detail: stageLabel(v.event, r.number) + (isPlaying(r.status) ? ' · Live' : ''),
                }))}
              />
            </h2>
            <span className="phase">{stageLabel(v.event, current.number)}</span>
            <Clock round={current} />
          </div>
          <div className="count">
            <strong>{reported}</strong> / {total} reported
          </div>
        </div>
        <div className="progress">
          <div style={{ width: (100 * reported) / (total || 1) + '%' }} />
        </div>
        <div className="filterbar">
          <SearchBox value={search} set={set} label="Find a player, legend or table" />
          <Filter
            label="match status"
            className="matchFilter"
            value={filter}
            onChange={filterBy}
            active={filter !== 'All'}
            options={filters.map((value) => ({
              value,
              label: value === 'All' ? 'All matches' : value,
            }))}
          />
          <div className="segment">
            {filters.map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => filterBy(f)}>
                {f === 'Following' && <Star size={14} />} {f}
              </button>
            ))}
          </div>
        </div>
        {!!round && (
          <button className="plainLink" onClick={() => v.navigate('Matches')}>
            Follow the latest round <ArrowRight size={14} />
          </button>
        )}
        {shown.some((m) => !m.result && v.matchOdds(m)) && (
          <p className="explain">
            Percentages estimate win chances from earlier rounds using only the legends. Open a
            match for the breakdown.
          </p>
        )}
        <div className="sheet">
          {shown.slice(0, limit).map((m) => (
            <MatchRow m={m} key={m.id} v={v} />
          ))}
          {!shown.length && (
            <Empty>
              {filter === 'Following' && !v.saved.size ? (
                <button onClick={() => v.navigate('Players')}>
                  Follow a player to see their matches here.
                </button>
              ) : (
                <button
                  onClick={() => {
                    filterBy('All')
                    set('')
                  }}
                >
                  No matches found. Clear filters
                </button>
              )}
            </Empty>
          )}
          {shown.length > limit && (
            <button className="more" onClick={() => more(limit + 50)}>
              Show more matches ({shown.length - limit} left) <ChevronDown size={15} />
            </button>
          )}
        </div>
      </div>
      <aside>
        {!!pinned.length && (
          <section className="sheet rail">
            <button className="railTitle" onClick={() => v.navigate('Following')}>
              <Star size={17} />
              Following <ArrowRight size={16} />
            </button>
            {pinned.map((m) => (
              <button className="mini" key={m.id} onClick={() => v.openMatch(m.id)}>
                <strong>{v.players.get(m.a)?.name}</strong>
                <Result m={m} v={v} />
                <strong>{v.players.get(m.b ?? '')?.name}</strong>
              </button>
            ))}
          </section>
        )}
        {v.standings && (
          <section className="sheet rail">
            <button className="railTitle" onClick={() => v.navigate('Standings')}>
              <Trophy size={18} />
              Standings <small>After R{v.standings.number}</small>
            </button>
            {v.standings.standings
              .slice()
              .sort((a, b) => a.rank - b.rank)
              .slice(0, 8)
              .map((s) => (
                <Leader key={s.playerId} v={v} s={s} />
              ))}
            <button className="more" onClick={() => v.navigate('Standings')}>
              Full standings <ArrowRight size={15} />
            </button>
          </section>
        )}
        <section className="sheet rail">
          <button className="railTitle" onClick={() => v.navigate('Schedule')}>
            Event format
            <ArrowRight size={16} />
          </button>
          {!v.info.dayOne ? (
            <button className="format" onClick={() => v.navigate('Schedule')}>
              <b>{formatLabel(v.info.format)}</b>
              {v.info.swiss ? v.info.swiss + ' rounds' : ''}
              {v.info.cut ? ' · Top ' + v.info.cut : ''}
            </button>
          ) : (
            ['Day 1 Swiss', 'Day 2 Swiss', 'Top ' + v.info.cut].map((p, i) => (
              <button
                key={p}
                className="format"
                onClick={() => v.navigate(i === 2 ? 'Bracket' : 'Schedule')}
              >
                <b>{p}</b>
                {
                  [
                    v.info.threshold + ' points to advance',
                    'Top ' + v.info.cut + ' advance',
                    'Single elimination',
                  ][i]
                }
              </button>
            ))
          )}
        </section>
      </aside>
    </div>
  )
}
