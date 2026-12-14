import { EU, inviteSource } from '../events'
import { useEffect } from 'react'
import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { ChevronRight, Trophy, ExternalLink, Star } from 'lucide-react'
import {
  bestLegend,
  chance,
  money,
  prizeRules,
  tiers,
  type Chances,
  type Forecast,
} from '../prizes'
import type { Player } from '../model'
import type { LocationState, View } from '../presentation'
import { legendArt, legendName, legendTitle, Portrait } from '../legends'
import { useUpdateState } from '../updates'
import { includes, SearchBox } from './shared'
import { DraftBoard } from './DraftBoard'
import { draftSource } from '../draft'
import './prizes.css'

const goals = [
  ['top8', 'Top 8', 8],
  ['top58', 'Top 58', 58],
  ['cash', 'Top 64', 64],
] as const
const tabs = { odds: 'Player odds', best: 'Best-Of', rewards: 'Rewards', draft: 'EU draft' }
type Page = NonNullable<LocationState['prizes']>
type Sort = 'rank' | (typeof goals)[number][0] | 'minimum'

function source(f: Forecast) {
  return f.trials === 0
    ? 'Final Swiss standings'
    : f.live
      ? 'Includes round ' + f.live + ' results'
      : 'After round ' + f.round
}
function loading(v: View) {
  if (!v.dayTwo.size) return 'Projections start when the Day 2 cut is official.'
  if (v.forecastFailed || v.forecast === null)
    return 'Waiting for complete standings. Odds will refresh automatically.'
  return v.event.status === 'COMPLETED'
    ? 'Loading prize results…'
    : 'Simulating the remaining Swiss rounds…'
}
function rate(f: Forecast, c: Chances, [key, , places]: (typeof goals)[number]) {
  return chance(c[key], !f.trials || c.worst <= places)
}
function bestRate(f: Forecast, c: Chances) {
  return c.best === null ? '—' : chance(c.best, !f.trials || c.field === 1)
}
function Method({ f }: { f: Forecast }) {
  return (
    <details className="raceMethod">
      <summary>
        {source(f)} · {f.trials ? 'How odds work' : 'How prizes work'}
      </summary>
      {!!f.trials && (
        <p>
          Estimates from {f.trials.toLocaleString('en-US')} simulations through round 12. We keep
          published pairings, byes, results and game scores. Future opponents are drawn by similar
          points, avoiding repeats where possible.{' '}
          {f.reset
            ? 'Published Day 2 records have reset.'
            : 'The model carries Day 1 points forward.'}{' '}
          Match odds use Legend win rates and head-to-head results in the selected scope. We model
          best-of-three games and use the observed draw rate. Player skill and intentional draws
          aren’t modeled separately.
        </p>
      )}
      {!!f.trials && (
        <p>
          We estimate OMW, game win rate and opponents’ game win rate for ties, then draw lots. Tiny
          chances can be missed. Even a perfect simulation record isn’t a guarantee.
        </p>
      )}
      <p>
        Minimum cash uses the worst finish still allowed by points, counting every rival who could
        tie or pass the player. It can understate the minimum when those rivals must play each
        other. After Swiss we use the published rank and confirmed playoff wins. Assumes continued
        participation and prize eligibility.
      </p>
    </details>
  )
}

export function PlayerPrizes({ v, p }: { v: View; p: Player }) {
  const f = v.forecast,
    c = f?.players[p.id]
  if (!v.dayTwo.has(p.id)) return null
  if (v.dayTwo.get(p.id) === 'Eliminated')
    return (
      <p className="raceNote">
        Missed the Day 2 cut · Out of contention for cash, Top 58 and Best-Of.
      </p>
    )
  if (!f || !c) return <p className="raceNote">{loading(v)}</p>
  return (
    <section className="profileRace">
      <div className="profilePrizeHead">
        <button className="raceLink" onClick={() => v.openPrizes?.('odds')}>
          <Trophy size={15} />
          {f.trials ? 'Prize odds' : 'Prizes'}
          <ChevronRight size={14} />
        </button>
        <span>
          Min. cash <b>{money(c.minimum)}</b>
        </span>
      </div>
      <div className="profileTargets">
        {goals.map((goal) => (
          <div key={goal[0]}>
            <span>{goal[1]}</span>
            <span className="chanceBar">
              <i style={{ width: c[goal[0]] * 100 + '%' }} />
            </span>
            <strong>{rate(f, c, goal)}</strong>
          </div>
        ))}
      </div>
      {c.best === null ? (
        <p className="raceNote">This Legend isn’t eligible for Best-Of.</p>
      ) : (
        <button
          className="bestLink"
          onClick={() => v.openPrizes?.('best', bestLegend(p.legend) ?? undefined)}
        >
          <span>
            Best-Of · {legendName(p.legend)}{' '}
            <b>
              #{c.legendRank} of {c.field}
            </b>
          </span>
          <strong>
            {bestRate(f, c)} <ChevronRight size={13} />
          </strong>
        </button>
      )}
    </section>
  )
}

function Rewards({ v }: { v: View }) {
  return (
    <div className="raceRewards">
      <section className="sheet">
        <h3>$50,000 prize pool</h3>
        {tiers.map(({ last, amount }, i) => {
          const first = i ? tiers[i - 1].last + 1 : 1
          return (
            <div key={last}>
              <span>{first === last ? '#' + last : '#' + first + '–' + last}</span>
              <strong>{money(amount)}</strong>
            </div>
          )
        })}
      </section>
      <section>
        <h3>Top 8 · Worlds</h3>
        <p>
          World Championship invitation, exclusive playmat and promo. Each quarterfinalist earns at
          least $1,500.
        </p>
        <h3>Top 58 · Legend draft</h3>
        <p>
          Pick an overnumbered foil plated Legend in finishing order, starting with the champion.
          All Legends can qualify. Places 59–64 still earn $250.
        </p>
        <button className="raceLink" onClick={() => v.openPrizes?.('draft')}>
          See Europe’s draft order <ChevronRight size={14} />
        </button>
        <h3>Best-Of · Foil plated Legend</h3>
        <p>
          Highest finisher on each eligible Legend from Unleashed, Vendetta or Radiance. Requires
          making Day 2. This award is separate from the Top 58 draft.
        </p>
      </section>
    </div>
  )
}

type Row = { player: Player; c: Chances }
// Each header plus the gap below a panel occupies about two player rows.
// Place long lists first, then fill the shortest column with the remaining races.
function raceColumns(rows: Row[], count: number) {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const code = bestLegend(row.player.legend)
    if (!code) continue
    if (!groups.has(code)) groups.set(code, [])
    groups.get(code)!.push(row)
  }
  const lanes = Array.from({ length: Math.min(count, groups.size) }, () => ({
    size: 0,
    groups: [] as [string, Row[]][],
  }))
  const races = [...groups]
  if (lanes.length > 1) races.sort((a, b) => b[1].length - a[1].length)
  for (const race of races) {
    const lane = lanes.reduce((a, b) => (a.size <= b.size ? a : b))
    lane.groups.push(race)
    lane.size += race[1].length + 2
  }
  return lanes
}
function jumpToLegend(code: string) {
  document.getElementById('best-' + code)?.scrollIntoView({ block: 'start' })
}
function Leaders({ v, rows, f, legend }: { v: View; rows: Row[]; f: Forecast; legend?: string }) {
  const medium = useMediaQuery('(min-width: 740px)', {})
  const wide = useMediaQuery('(min-width: 1120px)', {})
  const lanes = raceColumns(rows, wide ? 3 : medium ? 2 : 1)
  useEffect(() => {
    if (!legend) return
    const frame = requestAnimationFrame(() => jumpToLegend(legend))
    return () => cancelAnimationFrame(frame)
  }, [legend])
  return (
    <>
      <p className="raceNote">
        {f.trials
          ? 'Odds of finishing first on each Legend after round 12.'
          : 'Final Swiss standings · Day 2 qualifiers'}
      </p>
      {!medium && lanes[0] && lanes[0].groups.length > 1 && (
        <div className="legendJumps" role="group" aria-label="Jump to Legend">
          {lanes[0].groups.map(([code]) => (
            <button
              key={code}
              aria-label={'Jump to ' + legendName(code)}
              title={legendName(code)}
              onClick={() => jumpToLegend(code)}
            >
              <Portrait player={{ legend: code }} size={32} />
            </button>
          ))}
        </div>
      )}
      <div className="bestGrid">
        {lanes.map((lane, index) => (
          <div className="bestColumn" key={index}>
            {lane.groups.map(([code, group]) => (
              <section
                id={'best-' + code}
                key={code}
                className="sheet"
                aria-label={legendTitle(code)}
              >
                <header>
                  <img src={legendArt(code)} alt="" />
                  <h3>{legendName(code)}</h3>
                  <span>
                    {group.length} {group.length === 1 ? 'player' : 'players'}
                  </span>
                  <small>{legendTitle(code).split(', ')[1]}</small>
                </header>
                {group.map(({ player, c }) => (
                  <button key={player.id} onClick={() => v.openPlayer(player.id)}>
                    <span>#{c.rank}</span>
                    <b>{player.name}</b>
                    <strong>
                      {bestRate(f, c)}
                      <span className="chanceBar">
                        <i style={{ width: (c.best ?? 0) * 100 + '%' }} />
                      </span>
                    </strong>
                    <ChevronRight size={14} />
                  </button>
                ))}
              </section>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

function Odds({ v, rows, f }: { v: View; rows: Row[]; f: Forecast }) {
  const [search, set] = useUpdateState('prizeSearch', '')
  const [sort, order] = useUpdateState<Sort>('prizeSort', 'rank')
  const [desc, reverse] = useUpdateState('prizeDesc', false)
  const [stars, follow] = useUpdateState('prizeStars', false)
  const list = rows
    .filter(({ player: p }) => includes(p, search) && (!stars || v.saved.has(p.id)))
    .sort(({ c: a }, { c: b }) => (a[sort] - b[sort]) * (desc ? -1 : 1) || a.rank - b.rank)
  function heading(key: Sort, label: string) {
    return (
      <th key={key} aria-sort={key === sort ? (desc ? 'descending' : 'ascending') : 'none'}>
        <button
          onClick={() => {
            reverse(sort === key ? !desc : key !== 'rank')
            order(key)
          }}
        >
          {label}
          {sort === key ? (desc ? ' ↓' : ' ↑') : ''}
        </button>
      </th>
    )
  }
  return (
    <>
      <div className="raceSearch">
        <SearchBox label="Search Day 2 players and legends" value={search} set={set} />
        <button aria-pressed={stars} aria-label="Following only" onClick={() => follow(!stars)}>
          <Star size={17} fill={stars ? 'currentColor' : 'none'} />
        </button>
      </div>
      <p className="raceKey">
        <span>Top 8 · Worlds</span>
        <span>Top 58 · Legend draft</span>
        <span>Top 64 · Cash</span>
      </p>
      <div className="sheet raceTable">
        <table>
          <thead>
            <tr>
              {heading('rank', 'Player')}
              {goals.map(([key, label]) => heading(key, label))}
              {heading('minimum', 'Min. cash')}
            </tr>
          </thead>
          <tbody>
            {list.map(({ player: p, c }) => (
              <tr key={p.id} onClick={() => v.openPlayer(p.id)}>
                <td>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      v.openPlayer(p.id)
                    }}
                  >
                    <span>#{c.rank}</span>
                    <Portrait player={p} size={30} />
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {legendName(p.legend)}
                        <span> · {money(c.minimum)} min.</span>
                      </small>
                    </span>
                  </button>
                </td>
                {goals.map((goal) => (
                  <td key={goal[0]}>
                    <strong>{rate(f, c, goal)}</strong>
                    <div>
                      <i style={{ width: c[goal[0]] * 100 + '%' }} />
                    </div>
                  </td>
                ))}
                <td>{money(c.minimum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="empty">No qualifying players match these filters.</p>}
      </div>
    </>
  )
}

export function PrizeRace({
  v,
  page: selection,
  legend,
}: {
  v: View
  page: Page
  legend?: string
}) {
  const page = v.info.id === EU && selection !== 'draft' ? 'best' : selection
  const f = v.forecast
  const rows = f
    ? Object.entries(f.players)
        .flatMap(([id, c]) => {
          const player = v.players.get(id)
          return player ? [{ player, c }] : []
        })
        .sort((a, b) => a.c.rank - b.c.rank)
    : []
  return (
    <section className="race">
      <div className="raceHeading">
        <h2>{page === 'draft' ? 'European Legend draft' : 'Prizes'}</h2>
        <a
          href={page === 'draft' ? draftSource : v.info.id === EU ? inviteSource : prizeRules}
          target="_blank"
          rel="noreferrer"
        >
          {page === 'draft' ? 'Official EU picks' : 'Riot prize rules'} <ExternalLink size={13} />
        </a>
      </div>
      <div className="raceHeading">
        <div className="raceTabs">
          {(Object.keys(tabs) as Page[])
            .filter((k) => v.info.id !== EU || k === 'draft' || k === 'best')
            .map((key) => (
              <button key={key} aria-pressed={page === key} onClick={() => v.openPrizes?.(key)}>
                {key === 'odds' && v.event.status === 'COMPLETED' ? 'Results' : tabs[key]}
              </button>
            ))}
        </div>
      </div>
      {page === 'draft' ? (
        <DraftBoard />
      ) : page === 'rewards' ? (
        <Rewards v={v} />
      ) : !f ? (
        <p className="raceNote" role="status">
          {loading(v)}
        </p>
      ) : (
        <>
          <Method f={f} />
          {page === 'best' ? (
            <Leaders v={v} rows={rows} f={f} legend={legend} />
          ) : (
            <Odds v={v} rows={rows} f={f} />
          )}
        </>
      )}
    </section>
  )
}
