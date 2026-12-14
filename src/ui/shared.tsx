import { AppLink } from './AppLink'
import { playerKey, publicRoster } from '../career'
import { UserRound } from 'lucide-react'
import {
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Check,
  ChevronRight,
  Link2,
  Search,
  Star,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { scores } from '../data'
import { readPath } from '../paths'
import { revision } from '../preview'
import type { Match, Player, Standing } from '../model'
import { legendName, legendTitle, Portrait } from '../legends'
import {
  isPlaying,
  normalizeSearch,
  playerLabel,
  record,
  table,
  type RankedStanding,
  type View,
} from '../presentation'
export function SearchBox({
  value,
  set,
  label,
  inputRef,
}: {
  inputRef?: React.Ref<HTMLInputElement>
  value: string
  set: (s: string) => void
  label: string
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => set('')}>
          <X size={16} />
        </button>
      )}
    </label>
  )
}
export function StarButton({
  p,
  v,
  showLabel = false,
}: {
  p: Player
  v: Pick<View, 'saved' | 'toggle'>
  showLabel?: boolean
}) {
  const saved = v.saved.has(p.id)
  const label = (saved ? 'Unfollow ' : 'Follow ') + p.name
  return (
    <button
      type="button"
      className={(showLabel ? 'followPlayer' : 'icon star') + (saved ? ' saved' : '')}
      aria-label={label}
      title={label}
      aria-pressed={saved}
      onClick={() => v.toggle(p.id)}
    >
      <Star size={showLabel ? 18 : 17} fill={saved ? 'currentColor' : 'none'} />
      {showLabel && (saved ? 'Following' : 'Follow')}
    </button>
  )
}
export function Identity({ p, detail, size = 38 }: { p: Player; detail?: string; size?: number }) {
  return (
    <span className="identity" title={playerLabel(p)}>
      <Portrait player={p} size={size} />
      <span>
        <strong>{p.name}</strong>
        <small>{detail ?? legendName(p.legend)}</small>
      </span>
    </span>
  )
}
export function CurrentRank({ v, p }: { v: View; p: Player }) {
  const s = v.latestByPlayer.get(p.id)
  if (!s) return null
  const label = 'Rank #' + s.rank + ' after round ' + s.round
  return (
    <span className="matchRank" title={label} aria-label={label}>
      #{s.rank}
    </span>
  )
}

export function PlayerStatus({ v, p }: { v: View; p: Player }) {
  const state = v.playerStatus(p)
  if (state === 'DISQUALIFIED')
    return (
      <small className="cutLabel" data-cut="Eliminated" title="Disqualified">
        DQ
      </small>
    )
  if (state === 'ELIMINATED')
    return (
      <small className="cutLabel" data-cut="Eliminated">
        Eliminated
      </small>
    )
  if (state !== 'ACTIVE') return <small>{state.toLowerCase()}</small>
  if (v.dayTwo.get(p.id) === 'Advanced')
    return (
      <small className="cutLabel" data-cut="Advanced">
        Day 2
      </small>
    )
  return null
}

export function Opponent({ v, p }: { v: View; p: Player }) {
  return (
    <span className="identity opponent" title={playerLabel(p)}>
      <Portrait player={p} size={32} />
      <span>
        <span className="sideName">
          <CurrentRank p={p} v={v} />
          <strong>{p.name}</strong>
        </span>
        <span className="opponentMeta">
          <small>{legendName(p.legend)}</small>
          <PlayerStatus v={v} p={p} />
        </span>
      </span>
    </span>
  )
}

export function CurrentMatch({
  v,
  p,
  m,
  compact = false,
}: {
  v: View
  p: Player
  m: Match
  compact?: boolean
}) {
  const first = m.a === p.id
  const opponent = v.players.get((first ? m.b : m.a) ?? '')
  const place = 'R' + m.round + ' · ' + table(m)
  const matchup = place + (opponent ? ' vs ' + opponent.name : '')
  const score = first ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]
  const action = (
    <button
      type="button"
      className="currentAction"
      onClick={() => v.openMatch(m.id)}
      aria-label={`View current match for ${p.name} · ${matchup}`}
    >
      <span>
        <strong>
          <i />
          <span>View current match</span>
          {!compact && <span className="liveShort">Live</span>}
        </strong>
        {compact && <small>{matchup}</small>}
      </span>
      {!!m.games.length && <b>{score.join('–')}</b>}
      <ArrowRight size={17} />
    </button>
  )
  if (compact) return action
  return (
    <div className="currentMatch">
      <div>
        {opponent && (
          <button onClick={() => v.openPlayer(opponent.id)}>
            <small>vs</small>
            <Opponent v={v} p={opponent} />
          </button>
        )}
        <button onClick={() => v.openRound(m.round)}>
          <span>{place}</span>
          <span className="liveShort">
            R{m.round}
            <small>{table(m)}</small>
          </span>
          <ChevronRight size={14} />
        </button>
      </div>
      {action}
    </div>
  )
}
export function Share() {
  const client = useQueryClient()
  const [copied, set] = useState(false)
  return (
    <button
      className="icon"
      aria-label={copied ? 'Link copied' : 'Copy link'}
      title={copied ? 'Copied' : 'Copy link'}
      onClick={async () => {
        const link = new URL(location.href)
        const { searchParams } = readPath(new URL(link))
        const snap =
          link.pathname === '/stats' ||
          link.pathname === '/players' ||
          link.pathname.startsWith('/players/')
            ? undefined
            : client.getQueryData(
                scores(
                  searchParams.has('tour') ? 'worlds' : (searchParams.get('event') ?? undefined),
                ).queryKey,
              )
        if (snap) link.searchParams.set('share', revision(snap))
        try {
          await navigator.clipboard.writeText(link.href)
          set(true)
          setTimeout(() => set(false), 2000)
        } catch {
          window.prompt('Copy link', link.href)
        }
      }}
    >
      {copied ? <Check color="var(--live)" size={18} /> : <Link2 size={18} />}
    </button>
  )
}
export function Result({ m, v }: { m: Match; v: View }) {
  const ready = !m.result && !isPlaying(v.rounds.get(m.round)?.status)
  return (
    <span className="result">
      {m.b ? (
        <>
          <b>{ready ? '–' : m.scoreA}</b>
          <span>:</span>
          <b>{ready ? '–' : m.scoreB}</b>
        </>
      ) : (
        <b>{m.result === 'double-loss' ? 'Loss' : 'Bye'}</b>
      )}
    </span>
  )
}
export function RankChange({ standing }: { standing: RankedStanding }) {
  const { rank, change } = standing
  if (change == null) return null
  const count = Math.abs(change)
  const direction = change > 0 ? 'Up' : change < 0 ? 'Down' : 'Unchanged'
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : ArrowRight
  const label =
    change === 0
      ? `Unchanged at #${rank}`
      : `${direction} ${count} ${count === 1 ? 'place' : 'places'} from #${rank + change} to #${rank}`
  return (
    <span
      className="rankChange"
      data-direction={direction}
      role="img"
      aria-label={label}
      title={label}
    >
      <Icon size={13} strokeWidth={2.5} aria-hidden />
      {count}
    </span>
  )
}

export function Leader({ s, v }: { s: Standing; v: View }) {
  const p = v.players.get(s.playerId)
  const standing = v.board.get(s.playerId)
  return p ? (
    <button className="leader" onClick={() => v.openPlayer(p.id)}>
      <span className="rank">
        {s.rank}
        {standing && <RankChange standing={standing} />}
      </span>
      <Identity p={p} size={32} detail={record(s)} />
      <b>
        {s.points}
        <small> pts</small>
      </b>
      <ChevronRight size={14} />
    </button>
  ) : null
}
export function includes(p: Player | undefined, search: string) {
  return (
    p &&
    normalizeSearch(playerLabel(p) + ' ' + legendTitle(p.legend)).includes(normalizeSearch(search))
  )
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>
}

export function ProfileLink({ p, v, compact = false }: { p: Player; v: View; compact?: boolean }) {
  if (!publicRoster(v.event)) return null
  return <PlayerProfileLink p={p} compact={compact} />
}

export function PlayerProfileLink({ p, compact = true }: { p: Player; compact?: boolean }) {
  if (!playerKey(p.profileId ?? p.id)) return null
  return (
    <AppLink
      href={'/players/' + encodeURIComponent(p.profileId ?? p.id)}
      className={compact ? 'icon profileShortcut' : 'profileButton'}
      onClick={(e) => e.stopPropagation()}
      title={'View profile for ' + p.name}
      aria-label={'View profile for ' + p.name}
    >
      <UserRound size={16} />
      {!compact && (
        <>
          View player profile
          <ArrowRight size={15} />
        </>
      )}
    </AppLink>
  )
}
