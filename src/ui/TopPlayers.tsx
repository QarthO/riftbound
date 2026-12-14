import { ChevronRight } from 'lucide-react'
import { legendName, Portrait } from '../legends'
import { record } from '../presentation'
import { tiers, type PlayerSummary } from '../players'
import { InfoTip } from './InfoTip'
import './top-players.css'
export function RankingInfo() {
  return (
    <InfoTip label="About player rankings">
      Wins on this Legend count 1.2 at Worlds, 1 at a regional championship, 0.5 at a qualifier and
      0.4 elsewhere. The score adds two wins and eight matches to steady small samples. Records and
      win rates are unweighted.
    </InfoTip>
  )
}
export function TopPlayers({
  code,
  rows,
  stale = false,
  compact = false,
}: {
  code: string
  rows: PlayerSummary[]
  stale?: boolean
  compact?: boolean
}) {
  return (
    <section className="leaders" aria-label={'Top ' + legendName(code) + ' players'}>
      {!compact && (
        <div className="leaderTitle">
          <Portrait player={{ legend: code }} size={36} />
          <h3>{legendName(code)}</h3>
          <RankingInfo />
        </div>
      )}
      {stale && <small>Some results unavailable</small>}
      {rows.map((p, i) => (
        <a className="leader" key={p.id} href={'/players/' + p.id}>
          <b>{i + 1}</b>
          <span>
            <strong>{p.name}</strong>
            <small>
              {p.total} {p.total === 1 ? 'match' : 'matches'} · {p.events}{' '}
              {p.events === 1 ? 'event' : 'events'}
            </small>
          </span>
          <span className="leaderTier" data-tier={p.tier}>
            {tiers[p.tier]}
          </span>
          <span>
            <strong>{((100 * p.wins) / p.total).toFixed(1)}%</strong>
            <small>{record(p)}</small>
          </span>
          <ChevronRight size={14} />
        </a>
      ))}
      {!rows.length && <p className="empty">No completed matches</p>}
    </section>
  )
}
