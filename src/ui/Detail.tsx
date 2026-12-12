import { useEffect, useRef } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { Portrait, legendTitle } from '../legends'
import type { Match, Player } from '../model'
import {
  currentMatch,
  isPlaying,
  playerLabel,
  pct,
  record,
  stageName,
  table,
  type View,
  type LocationState,
} from '../presentation'
import { CurrentMatch, Empty, Identity, RankChange, Result, Share, StarButton } from './shared'
import { MatchOdds } from './LegendOdds'
import { Clock } from './Matches'

export function Detail({ where, v, close }: { where: LocationState; v: View; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const p = v.players.get(where.player ?? ''),
    m = v.matches.get(where.match ?? '')
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={p?.name ?? 'Match details'}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialogBody">
        <div className="dialogHead">
          <span>
            {p ? 'Player profile' : m ? 'Round ' + m.round + ' · ' + table(m) : 'Details'}
          </span>
          <Share />
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {p ? (
          <Profile p={p} v={v} />
        ) : m ? (
          <MatchDetail v={v} m={m} />
        ) : (
          <Empty>We couldn’t find this player or match in the event.</Empty>
        )}
      </div>
    </dialog>
  )
}
function Profile({ p, v }: { p: Player; v: View }) {
  const s = v.board.get(p.id)
  const history = v.history.get(p.id) ?? []
  const live = currentMatch(v, p)
  const schedule = history.filter((m) => m !== live).reverse()
  const next = history.at(-1)
  const active = p.status === 'ACTIVE' && v.event.status !== 'COMPLETED'
  const waiting = active && !!next?.result && next.round === v.latest?.number && next.round < 15
  const stillIn =
    next &&
    next.round !== 6 &&
    next.round !== 12 &&
    (next.round < 13 ||
      next.result === 'bye' ||
      ((next.result === 'a' || next.result === 'b') && next[next.result] === p.id))
  return (
    <>
      <div className="profile">
        <Portrait player={p} size={70} />
        <div>
          <h2>{p.name}</h2>
          <p>{legendTitle(p.legend)}</p>
          <small>
            {playerLabel(p)} · {p.status.toLowerCase()}
          </small>
        </div>
        <StarButton p={p} v={v} />
      </div>
      {s && (
        <>
          <div className="stats">
            {[
              ['Rank', '#' + s.rank],
              ['Record', record(s)],
              ['Points', s.points],
            ].map(([label, val]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{val}</strong>
              </div>
            ))}
          </div>
          <p className="ties">
            After round {v.standings?.number} · OMW {pct(s.omw)} · GW {pct(s.gw)} · OGW {pct(s.ogw)}
          </p>
        </>
      )}
      {live && <CurrentMatch v={v} p={p} m={live} />}
      {(!live || schedule.length > 0) && <h3>Match schedule</h3>}
      {waiting && stillIn && (
        <div className="waiting">Round {next.round + 1} · Awaiting pairings</div>
      )}
      {waiting && next.round === 6 && v.standings?.number === 6 && s && s.points >= 12 && (
        <div className="waiting">Qualified for Day 2 · Awaiting pairings</div>
      )}
      {!history.length && <Empty>No matches published.</Empty>}
      {schedule.map((m) => {
        const standing = v.boards.get(m.round)?.get(p.id)
        const pendingRank = m.result && m.round <= 12 && !v.rounds.get(m.round)?.standings.length
        const first = m.a === p.id
        const other = v.players.get((first ? m.b : m.a) ?? '')
        const won = (first ? 'a' : 'b') === m.result
        const status = m.result
          ? m.result === 'bye'
            ? 'Bye'
            : m.result === 'draw'
              ? 'Draw'
              : won
                ? 'Win'
                : 'Loss'
          : isPlaying(v.rounds.get(m.round)?.status)
            ? 'Live'
            : 'Paired'
        return (
          <div className="history" key={m.id}>
            <button className="roundLink" onClick={() => v.openRound(m.round)}>
              R{m.round}
              <small>{table(m)}</small>
            </button>
            {other ? (
              <button onClick={() => v.openPlayer(other.id)}>
                <Identity p={other} size={32} />
              </button>
            ) : (
              <span>No opponent</span>
            )}
            <button className="outcome" onClick={() => v.openMatch(m.id)}>
              <span>
                <span className="matchOutcome">
                  <span className={'status ' + status}>{status}</span>
                  {m.b && m.result !== 'double-loss' && (m.result || m.games.length > 0)
                    ? (first ? m.scoreA : m.scoreB) + '–' + (first ? m.scoreB : m.scoreA)
                    : null}
                </span>
                {standing ? (
                  <span className="afterMatchRank">
                    #{standing.rank}
                    <RankChange standing={standing} />
                  </span>
                ) : pendingRank ? (
                  <small>Rank pending</small>
                ) : null}
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
        )
      })}
    </>
  )
}
function MatchDetail({ v, m }: { v: View; m: Match }) {
  const r = v.rounds.get(m.round)!
  const a = v.players.get(m.a)!,
    b = m.b ? v.players.get(m.b) : null
  const winner = m.result === 'a' ? a : m.result === 'b' ? b : null
  return (
    <>
      <div className="duel">
        {[a, b].map((p, i) =>
          p ? (
            <div key={p.id}>
              <button onClick={() => v.openPlayer(p.id)}>
                <Portrait player={p} size={74} />
                <strong>{p.name}</strong>
                <small>{legendTitle(p.legend)}</small>
              </button>
              <StarButton p={p} v={v} />
            </div>
          ) : (
            <span key={i}>Bye</span>
          ),
        )}
        <Result m={m} v={v} />
      </div>
      <div className="summary">
        {winner ? (
          winner.name + ' won'
        ) : m.result === 'double-loss' ? (
          'Double loss'
        ) : m.result === 'draw' ? (
          'Draw'
        ) : m.result === 'bye' ? (
          'Automatic win'
        ) : isPlaying(r.status) ? (
          <>
            In progress <Clock round={r} />
          </>
        ) : (
          'Awaiting result'
        )}
      </div>
      {b && <MatchOdds v={v} m={m} />}
      <button className="roundInfo" onClick={() => v.openRound(m.round)}>
        {stageName(m.round)} · Round {m.round}{' '}
        {r.startedAt &&
          ' · ' +
            new Date(r.startedAt).toLocaleTimeString('en-US', {
              timeZone: 'America/Los_Angeles',
              hour: 'numeric',
              minute: '2-digit',
              timeZoneName: 'short',
            })}
        <ChevronRight size={16} />
      </button>
      {b && (
        <>
          <h3>Games</h3>
          {m.games.length ? (
            m.games.map((g, i) => {
              const p = g === 'a' ? a : g === 'b' ? b : null
              return (
                <div key={i} className="gameRow">
                  Game {i + 1}
                  {p ? (
                    <button onClick={() => v.openPlayer(p.id)}>
                      <Portrait player={p} size={25} />
                      {p.name} won <ChevronRight size={14} />
                    </button>
                  ) : (
                    <span>{g === 'double-loss' ? 'Double loss' : 'Draw'}</span>
                  )}
                </div>
              )
            })
          ) : (
            <p className="waiting">No game scores reported yet.</p>
          )}
        </>
      )}
      <h3>Player schedules</h3>
      {[a, b].map(
        (p) =>
          p && (
            <button className="scheduleLink" key={p.id} onClick={() => v.openPlayer(p.id)}>
              <Identity p={p} />
              <b>{record(v.board.get(p.id))}</b>
              <ChevronRight size={16} />
            </button>
          ),
      )}
    </>
  )
}
