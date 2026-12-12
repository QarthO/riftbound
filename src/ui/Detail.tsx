import { useEffect, useRef } from 'react'
import { ChevronRight, Trophy, X } from 'lucide-react'
import { Portrait, legendName, legendTitle } from '../legends'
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
import { CurrentMatch, Empty, Opponent, RankChange, Result, Share, StarButton } from './shared'
import { PlayerPrizes } from './PrizeRace'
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
      className={m && !p ? 'matchDialog' : undefined}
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
          {m && !p ? <MatchHeading m={m} v={v} /> : <span>{p ? 'Player profile' : 'Details'}</span>}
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
  const s = v.latestByPlayer.get(p.id)
  const history = v.history.get(p.id) ?? []
  const live = currentMatch(v, p)
  const schedule = history.filter((m) => m !== live).reverse()
  const next = history.at(-1)
  const status = v.playerStatus(p)
  const active = status === 'ACTIVE' && v.event.status !== 'COMPLETED'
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
            {playerLabel(p)} · {status.toLowerCase()}
            {status !== p.status && p.status === 'DROPPED' && ' · dropped'}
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
            After round {s.round} · OMW {pct(s.omw)} · GW {pct(s.gw)} · OGW {pct(s.ogw)}
          </p>
        </>
      )}
      {live && <CurrentMatch v={v} p={p} m={live} />}
      <PlayerPrizes v={v} p={p} />
      {(!live || schedule.length > 0) && <h3>Match schedule</h3>}
      {waiting && stillIn && (
        <div className="waiting">Round {next.round + 1} · Awaiting pairings</div>
      )}
      {waiting && next.round === 6 && v.dayTwo.get(p.id) === 'Advanced' && (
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
                <Opponent p={other} v={v} />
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
type MatchProps = { v: View; m: Match }

function MatchHeading({ v, m }: MatchProps) {
  const start = v.rounds.get(m.round)?.startedAt
  return (
    <button className="roundInfo" onClick={() => v.openRound(m.round)}>
      <span>
        Round {m.round} · {table(m)}
        <small>
          {stageName(m.round)}
          {start &&
            ' · ' +
              new Date(start).toLocaleTimeString('en-US', {
                timeZone: 'America/Los_Angeles',
                hour: 'numeric',
                minute: '2-digit',
                timeZoneName: 'short',
              })}
        </small>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}

function Competitor({ v, p, won }: { v: View; p: Player; won: boolean }) {
  const s = v.latestByPlayer.get(p.id)
  const label = p.name + (won ? ' won · ' : ' · ') + 'View player schedule'
  return (
    <div className={won ? 'competitor winner' : 'competitor'}>
      <button
        className="playerLink"
        onClick={() => v.openPlayer(p.id)}
        aria-label={label}
        title={label}
      >
        <Portrait player={p} size={60} />
        <strong>
          {won && <Trophy size={14} aria-hidden />}
          {p.name}
        </strong>
        <small title={legendTitle(p.legend)}>{legendName(p.legend)}</small>
        <span>
          {s ? '#' + s.rank + ' · ' + record(s) : 'Schedule'} <ChevronRight size={13} />
        </span>
      </button>
      <StarButton p={p} v={v} />
    </div>
  )
}

function MatchDetail({ v, m }: MatchProps) {
  const r = v.rounds.get(m.round)!
  const a = v.players.get(m.a)!
  const b = m.b ? v.players.get(m.b) : null
  const live = !m.result && isPlaying(r.status)
  return (
    <div className="matchDetails">
      <div className="duel">
        <Competitor p={a} v={v} won={m.result === 'a'} />
        <div className="scoreLine">
          <Result m={m} v={v} />
          <span className={live ? 'Live' : undefined}>
            {m.result === 'double-loss'
              ? 'Double loss'
              : m.result === 'draw'
                ? 'Draw'
                : m.result === 'bye'
                  ? 'Automatic win'
                  : m.result
                    ? 'Final'
                    : live
                      ? 'Live'
                      : 'Paired'}
          </span>
          {live && <Clock round={r} />}
        </div>
        {b ? <Competitor p={b} v={v} won={m.result === 'b'} /> : <small>No opponent</small>}
      </div>
      {b && (
        <>
          <div className="gameStrip" role="group" aria-label="Game results">
            {m.games.length ? (
              m.games.map((game, i) => {
                const p = game === 'a' ? a : game === 'b' ? b : null
                const label = 'Game ' + (i + 1)
                return (
                  <div key={i}>
                    <small>{label}</small>
                    {p ? (
                      <button
                        onClick={() => v.openPlayer(p.id)}
                        title={p.name + ' won'}
                        aria-label={label + ' · ' + p.name + ' won'}
                      >
                        <Portrait player={p} size={18} />
                        <span>{p.name}</span>
                      </button>
                    ) : (
                      <span>{game === 'double-loss' ? 'Double loss' : 'Draw'}</span>
                    )}
                  </div>
                )
              })
            ) : (
              <small>No game scores reported yet.</small>
            )}
          </div>
          <MatchOdds v={v} m={m} />
        </>
      )}
    </div>
  )
}
