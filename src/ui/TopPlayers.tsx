import { AppLink } from './AppLink'
import { Honors } from './Honors'
import { ChevronRight, Star } from 'lucide-react'
import { legendName, Portrait } from '../legends'
import { record } from '../presentation'
import { type PlayerSummary } from '../players'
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
  saved,
}: {
  code: string
  rows: PlayerSummary[]
  stale?: boolean
  compact?: boolean
  saved?: Set<string>
}) {
  const followed = (p: PlayerSummary) =>
    saved?.has(p.id) || !!(p.sourceId && saved?.has(p.sourceId))
  const visible = rows.filter((p, i) => (p.rank ?? i + 1) <= 5 || p.bestOf || followed(p))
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
      <div className="leaderList" key={code}>
        {visible.map((p, i) => (
          <AppLink
            key={p.id}
            className="leader"
            data-followed={followed(p) || undefined}
            href={'/players/' + p.id}
          >
            <b>{p.rank ?? i + 1}</b>
            <span>
              <strong>
                {followed(p) && <Star aria-label="Following" size={12} fill="currentColor" />}{' '}
                {p.name}
              </strong>
              <small>
                {p.total} {p.total === 1 ? 'match' : 'matches'} · {p.events}{' '}
                {p.events === 1 ? 'event' : 'events'}
              </small>
            </span>
            <Honors tier={p.tier} bestOf={p.bestOf} events={p.bestOfEvents} />
            <span>
              <strong>{((100 * p.wins) / p.total).toFixed(1)}%</strong>
              <small>{record(p)}</small>
            </span>
            <ChevronRight size={14} />
          </AppLink>
        ))}
      </div>
      {!rows.length && <p className="empty">No completed matches</p>}
    </section>
  )
}
