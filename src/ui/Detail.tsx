import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Trophy, X } from 'lucide-react'
import { Portrait, legendName, legendTitle } from '../legends'
import type { Match, Player } from '../model'
import {
  currentMatch,
  isPlaying,
  playerLabel,
  pct,
  record,
  table,
  type View,
  type LocationState,
} from '../presentation'
import { CurrentMatch, Empty, Opponent, RankChange, Result, Share, StarButton } from './shared'
import { NA, stageLabel } from '../events'
import { PlayerPrizes } from './PrizeRace'
import { MatchOdds } from './LegendOdds'
import { Clock } from './Matches'
import './profile.css'

export function Detail({ where, v, close }: { where: LocationState; v: View; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const p = v.players.get(where.player ?? ''),
    m = v.matches.get(where.match ?? '')
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLElement>('.profile h2')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  return (
    <dialog
      className={p ? 'profileDialog' : m ? 'matchDialog' : undefined}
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
      {p ? (
        <Profile key={p.id} p={p} v={v} close={close} />
      ) : (
        <div className="dialogBody">
          <div className="dialogHead">
            {m ? <MatchHeading m={m} v={v} /> : <span>Details</span>}
            <Share />
            <button className="icon" aria-label="Close" onClick={close}>
              <X size={20} />
            </button>
          </div>
          {m ? (
            <MatchDetail v={v} m={m} />
          ) : (
            <Empty>We couldn’t find this player or match in the event.</Empty>
          )}
        </div>
      )}
    </dialog>
  )
}
const phases = ['Day 1', 'Day 2', 'Top 8'] as const

function Profile({ p, v, close }: { p: Player; v: View; close: () => void }) {
  const phaseOf = (m: Match) =>
    v.rounds.get(m.round)?.stage === 3 || m.round > (v.info.swiss ?? Infinity)
      ? 2
      : v.info.dayOne && m.round > v.info.dayOne
        ? 1
        : 0
  const s = v.latestByPlayer.get(p.id)
  const history = v.history.get(p.id) ?? []
  const live = currentMatch(v, p)
  const [chosen, setPhase] = useState<ReturnType<typeof phaseOf> | null>(null)
  const available = Array.from(new Set(history.map(phaseOf)))
  const latest = available.at(-1)
  const phase = chosen !== null && available.includes(chosen) ? chosen : latest
  const schedule = history.filter((m) => m !== live && phaseOf(m) === phase).reverse()
  const next = history.at(-1)
  const status = v.playerStatus(p)
  const active = status === 'ACTIVE' && v.event.status !== 'COMPLETED'
  const waiting =
    v.info.id === NA &&
    active &&
    !!next?.result &&
    next.round === v.latest?.number &&
    next.round < 15
  const stillIn =
    next &&
    next.round !== 6 &&
    next.round !== 12 &&
    (next.round < 13 ||
      next.result === 'bye' ||
      ((next.result === 'a' || next.result === 'b') && next[next.result] === p.id))
  const qualified = v.dayTwo.get(p.id) === 'Advanced'
  const awaiting = waiting && (stillIn || (next.round === 6 && qualified))
  return (
    <div className="profileLayout">
      <div className="playerMeta">
        <div className="profile">
          <Portrait player={p} size={58} />
          <div>
            <h2 tabIndex={-1} title={playerLabel(p)}>
              {p.name}
            </h2>
            <p>{legendTitle(p.legend)}</p>
            <small>
              {p.tag && '#' + p.tag + ' · '}
              <span
                data-cut={
                  status === 'ELIMINATED'
                    ? 'Eliminated'
                    : qualified && active
                      ? 'Advanced'
                      : undefined
                }
              >
                {status.toLowerCase()}
              </span>
              {status !== p.status && p.status === 'DROPPED' && ' · dropped'}
              {s && ' · After R' + s.round}
            </small>
          </div>
        </div>
        {s && (
          <div className="profileStats">
            {[
              ['Rank', '#' + s.rank, 'OMW', pct(s.omw)],
              ['Record', record(s), 'GW', pct(s.gw)],
              ['Points', s.points, 'OGW', pct(s.ogw)],
            ].map(([label, val, tie, percent]) => (
              <div key={label}>
                {label}
                <strong>{val}</strong>
                <small>
                  {tie} {percent}
                </small>
              </div>
            ))}
          </div>
        )}
        {v.included.some((s) => s.players.has(s.info.id + ':' + p.id)) && (
          <details className="raceMethod">
            <summary>Other tournaments in scope</summary>
            {v.included.map((s) => {
              const key = s.info.id + ':' + p.id
              const entrant = s.players.get(key)
              if (!entrant) return null
              const matches = s.matches.filter((m) => m.a === key || m.b === key)
              return (
                <a
                  key={s.info.id}
                  className="raceLink"
                  href={'/?event=' + s.info.id + '&player=' + encodeURIComponent(p.id)}
                >
                  {s.info.name} · {legendName(entrant.legend)} · {matches.length} matches
                </a>
              )
            })}
          </details>
        )}
        {v.info.id === NA && <PlayerPrizes v={v} p={p} />}
      </div>
      <div className="playerSchedule">
        <div className="scheduleHead">
          <h3>Matches</h3>
          {available.length > 1 && (
            <div className="phaseTabs" role="group" aria-label="Match schedule">
              {available.map((i) => (
                <button
                  key={i}
                  aria-pressed={phase === i}
                  onClick={() => setPhase(i === latest ? null : i)}
                >
                  {i === 2 ? 'Top ' + (v.info.cut ?? 8) : v.info.dayOne ? phases[i] : 'Swiss'}
                </button>
              ))}
            </div>
          )}
          <div className="playerActions">
            <StarButton p={p} v={v} />
            <Share />
            <button className="icon" aria-label="Close" onClick={close}>
              <X size={20} />
            </button>
          </div>
        </div>
        {live && phase === phaseOf(live) && <CurrentMatch v={v} p={p} m={live} />}
        {awaiting && phase === latest && (
          <div className="waiting">
            {next.round === 6 ? 'Qualified for Day 2' : 'Round ' + (next.round + 1)} · Awaiting
            pairings
          </div>
        )}
        {!history.length && <Empty>No matches published.</Empty>}
        {schedule.map((m) => {
          const standing = v.boards.get(m.round)?.get(p.id)
          const pendingRank =
            m.result &&
            v.rounds.get(m.round)?.stage !== 3 &&
            !v.rounds.get(m.round)?.standings.length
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
      </div>
    </div>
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
          {stageLabel(v.event, m.round)}
          {start &&
            ' · ' +
              new Date(start).toLocaleTimeString('en-US', {
                timeZone: v.info.id === NA ? 'America/Los_Angeles' : 'UTC',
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
          {v.previous.map((s) => {
            const left = s.info.id + ':' + a.id,
              right = s.info.id + ':' + b.id
            return s.matches
              .filter(
                (m) =>
                  m.result && ((m.a === left && m.b === right) || (m.b === left && m.a === right)),
              )
              .map((m) => (
                <a
                  className="raceLink"
                  key={s.info.id + m.id}
                  href={'/?event=' + s.info.id + '&match=' + m.id}
                >
                  Previous meeting · {s.info.name} · R{m.round} <ChevronRight size={14} />
                </a>
              ))
          })}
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
              <small>
                {m.result ? 'Individual game order unavailable.' : 'No game scores reported yet.'}
              </small>
            )}
          </div>
          <MatchOdds v={v} m={m} />
        </>
      )}
    </div>
  )
}
