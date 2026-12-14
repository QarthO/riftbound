import { useClock } from './useClock'
import { localDate } from '../time'
import { AppLink } from './AppLink'
import { useWindowTable, type ListColumn } from './useWindowTable'
import { Tier } from './EventBoard'
import { countLabel, recordLabel } from './legend-numbers'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowLeftRight,
  ChevronRight,
  ChevronsUpDown,
  RotateCcw,
  X,
} from 'lucide-react'
import { TopPlayers, RankingInfo } from './TopPlayers'
import { InfoTip } from './InfoTip'
import type { PlayerSummary } from '../players'
import { formatLabel } from '../events'
import { lookupLegend } from '../legend-data'
import { legendName, legendTitle, legendArt, Portrait } from '../legends'
import { played, rateLabel, winRate } from '../legend-stats'
import { pathFor } from '../paths'
import { normalizeSearch } from '../presentation'
import { historyStats, type StatsFeed, type StatsSearch, type StatsView } from '../stats'
import { watchUpdates } from '../updates'
import { Header, Footer } from './Header'
import { SetLabel, setSuffix } from './SetLabel'
import { Filter } from './Filter'
import { FilterDrawer } from './FilterDrawer'
import { DatePicker } from './DatePicker'
import { SearchBox } from './shared'
import './legends.css'
import './stats.css'

type Props = {
  saved?: Set<string>
  leaders?: { rows: PlayerSummary[]; stale: boolean }
  feed: StatsFeed
  failed: boolean
  where: StatsSearch
  change: (next: StatsSearch) => void
  go: (tour: 'events' | 'worlds') => void
}
const percent = (n: number) => (100 * n).toFixed(1) + '%'
const choice = (code: string) => ({
  value: code,
  legend: code,
  label: legendName(code),
  detail: lookupLegend(code)?.title,
})
const columns = { entries: 'Entries', matches: 'Matches', rate: 'Win rate' }
type Sort = keyof typeof columns

type Ranked = { row: StatsView['rows'][number]; rank: number }
const rankColumns: ListColumn<Ranked>[] = [
  { accessorKey: 'rank' },
  { id: 'legend', accessorFn: (r) => r.row.code },
  { id: 'entries', accessorFn: (r) => r.row.entries },
  { id: 'matches', accessorFn: (r) => played(r.row) },
  { id: 'record', accessorFn: (r) => recordLabel(r.row) },
  { id: 'rate', accessorFn: (r) => winRate(r.row) },
]
function Rankings({ view, select }: { view: StatsView; select: (code: string) => void }) {
  const [search, query] = useState('')
  const [min, minimum] = useState('0')
  const [sort, order] = useState<Sort>('rate')
  const [desc, reverse] = useState(true)
  const value = (row: StatsView['rows'][number]) =>
    sort === 'entries' ? row.entries : sort === 'matches' ? played(row) : winRate(row)
  const ranked = view.rows.slice().sort((a, b) => {
    const x = value(a),
      y = value(b)
    return x == null || y == null
      ? Number(x == null) - Number(y == null)
      : (x - y) * (desc ? -1 : 1)
  })
  const shown = ranked
    .map((row, i) => ({ row, rank: i + 1 }))
    .filter(
      ({ row }) =>
        played(row) >= Number(min) &&
        normalizeSearch(legendTitle(row.code) + ' ' + row.code).includes(normalizeSearch(search)),
    )
  const body = useRef<HTMLTableSectionElement>(null)
  const table = useWindowTable(shown, rankColumns, (r) => r.row.code, body, 60)
  function heading(key: Sort) {
    const Icon = sort !== key ? ChevronsUpDown : desc ? ArrowDown : ArrowUp
    return (
      <th aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'}>
        <button
          onClick={() => {
            order(key)
            reverse(key !== sort || !desc)
          }}
        >
          {columns[key]}
          <Icon size={13} />
        </button>
      </th>
    )
  }
  return (
    <section className="archiveRanks">
      <div className="archiveSearch">
        <SearchBox label="Search Legends" value={search} set={query} />
        <Filter
          label="Minimum matches"
          value={min}
          onChange={minimum}
          active={min !== '0'}
          options={[
            { value: '0', label: 'All match counts', short: 'All sizes' },
            ...['10', '25', '50', '100'].map((n) => ({
              value: n,
              label: n + '+ matches',
              short: n + '+',
            })),
          ]}
        />
      </div>
      <div className="sheet legendTable">
        <table aria-label="Historical Legend rankings">
          <thead>
            <tr>
              <th>#</th>
              <th>Legend</th>
              {heading('entries')}
              {heading('matches')}
              <th>W–L–D</th>
              {heading('rate')}
            </tr>
          </thead>
          <tbody ref={body}>
            {table.before > 0 && <tr aria-hidden="true" style={{ height: table.before }} />}
            {table.rows.map(({ original: { row, rank } }) => (
              <tr
                style={{ height: 60 }}
                key={row.code}
                data-side={row.code === view.code ? 'left' : undefined}
                onClick={() => select(row.code)}
              >
                <td>{value(row) == null ? '—' : rank}</td>
                <td>
                  <button
                    aria-label={'View history for ' + legendTitle(row.code)}
                    aria-pressed={row.code === view.code}
                  >
                    <Portrait player={{ legend: row.code }} size={36} />
                    <span>
                      {legendName(row.code)}
                      <small>{lookupLegend(row.code)?.title ?? row.code}</small>
                    </span>
                  </button>
                </td>
                <td>
                  {countLabel(row.entries)}
                  <small>{percent(row.entries / view.field)}</small>
                </td>
                <td>{countLabel(played(row))}</td>
                <td>{recordLabel(row)}</td>
                <td>
                  {rateLabel(row)}
                  <span className="rateTrack">
                    <i style={{ width: percent(winRate(row) ?? 0) }} />
                  </span>
                </td>
              </tr>
            ))}
            {table.after > 0 && <tr aria-hidden="true" style={{ height: table.after }} />}
          </tbody>
        </table>
        {!shown.length && (
          <p className="archiveEmpty">
            No matching Legends.{' '}
            <button
              onClick={() => {
                query('')
                minimum('0')
              }}
            >
              Clear search
            </button>
          </p>
        )}
      </div>
    </section>
  )
}

type Mode = 'rate' | 'share' | 'opponents' | 'players'
function Results({
  mode,
  setMode,
  view,
  where,
  change,
  options,
  leaders,
  saved,
}: {
  mode: Mode
  setMode: (value: Mode) => void
  view: StatsView
  options: ReturnType<typeof choice>[]
} & Pick<Props, 'where' | 'change' | 'leaders' | 'saved'>) {
  const { zone } = useClock()
  const { legend, code, result, history } = view
  const [expanded, expand] = useState(false)
  const vs = where.vs
  if (!code) return null
  function choose(next: string, opponent?: string) {
    change({ ...where, legend: next, vs: opponent || undefined })
    setMode(opponent ? 'rate' : 'players')
    expand(false)
  }
  const share = mode === 'share' && !vs
  const timeline = history.map((item) => ({
    ...item,
    value: share ? item.row.entries / item.event.field : winRate(item.stats),
  }))
  const opponents = [...(legend?.opponents ?? [])].sort((a, b) => played(b[1]) - played(a[1]))
  const detail = lookupLegend(code)?.title ?? code
  const metrics: [string, React.ReactNode][] = [
    ['Win rate', rateLabel(result)],
    ['W–L–D', recordLabel(result)],
    ['Matches', result ? countLabel(played(result)) : 0],
    vs
      ? ['Events', history.filter((h) => h.stats).length]
      : ['Field share', legend ? percent(legend.entries / view.field) : '—'],
  ]
  return (
    <section className="sheet archiveDetail" aria-label="Legend history">
      <div className="archiveArt">
        <img src={legendArt(code)} alt="" />
        <div className="archiveSelectors">
          <div>
            <Filter
              label="Legend history"
              className="archivePick"
              value={code}
              options={options}
              onChange={(value) => choose(value, vs === value ? code : vs)}
            />
            <p title={detail}>{detail}</p>
          </div>
          <div className="archiveVersus" data-paired={!!vs}>
            <Filter
              label="Opponent"
              value={vs ?? ''}
              active={!!vs}
              onChange={(value) => choose(code, value)}
              options={[
                { value: '', label: 'All opponents', short: 'Opponent' },
                ...options.filter((o) => o.value !== code),
              ]}
            />
            {vs && (
              <>
                <button
                  className="icon"
                  aria-label="Swap Legends"
                  title="Swap Legends"
                  onClick={() => choose(vs, code)}
                >
                  <ArrowLeftRight size={16} />
                </button>
                <button
                  className="icon clearPair"
                  aria-label="Clear opponent"
                  title="Clear opponent"
                  onClick={() => choose(code)}
                >
                  <X size={17} />
                </button>
              </>
            )}
          </div>
        </div>
        <dl>
          {metrics.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="archiveTabs">
        {!vs && (
          <button aria-pressed={mode === 'players'} onClick={() => setMode('players')}>
            Top players
          </button>
        )}
        <button aria-pressed={mode === 'rate'} onClick={() => setMode('rate')}>
          Win rate
        </button>
        {!vs && (
          <button aria-pressed={share} onClick={() => setMode('share')}>
            Field share
          </button>
        )}
        <button aria-pressed={mode === 'opponents'} onClick={() => setMode('opponents')}>
          Matchups
        </button>
        {mode === 'players' && !vs && <RankingInfo />}
      </div>
      {mode === 'players' && !vs ? (
        leaders ? (
          <TopPlayers saved={saved} compact rows={leaders.rows} code={code} stale={leaders.stale} />
        ) : (
          <p className="archiveEmpty">Player rankings unavailable</p>
        )
      ) : mode === 'opponents' ? (
        <div className="archiveMatchups" key={code}>
          {opponents.map(([opp, t]) => (
            <button className="archiveOpponent" key={opp} onClick={() => choose(code, opp)}>
              <Portrait player={{ legend: opp }} size={30} />
              <span>
                {legendName(opp)}
                <small>
                  {countLabel(played(t))} {played(t) === 1 ? 'match' : 'matches'}
                </small>
              </span>
              <span>{recordLabel(t)}</span>
              <b>{rateLabel(t)}</b>
              <ChevronRight size={15} />
            </button>
          ))}
          {!opponents.length && (
            <p className="archiveEmpty">No published matchups for this selection.</p>
          )}
        </div>
      ) : (
        <div className="archiveTimeline" key={code + mode + (vs ?? '')}>
          {!history.length && (
            <p className="archiveEmpty">
              No entries for {legendName(code)} in these events. Try a different date range or set.
            </p>
          )}
          {timeline
            .slice()
            .reverse()
            .slice(0, expanded ? undefined : 6)
            .map(({ event, row, stats, value }, i) => {
              const t = event.info
              const previous = timeline[timeline.length - i - 2]
              const delta =
                value != null && previous?.value != null
                  ? Math.round((value - previous.value) * 1000) / 10
                  : null
              const label = share
                ? row.entries + ' of ' + event.field + ' entries'
                : stats
                  ? recordLabel(stats)
                  : 'No meetings'
              return (
                <AppLink
                  key={t.id}
                  href={
                    t.id.startsWith('uvs-')
                      ? 'https://locator.riftbound.uvsgames.com/events/' + t.id.slice(4)
                      : pathFor({ event: t.id, tab: 'Legends', scope: 'event', legend: code, vs })
                  }
                  className="archivePoint"
                  title={t.name}
                >
                  <strong>
                    <Tier item={t} />
                    {t.name}
                  </strong>
                  <b>
                    {delta != null && (
                      <span
                        className="archiveDelta"
                        data-up={delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}
                        title={'Change in percentage points since ' + previous.event.info.name}
                      >
                        {delta > 0 ? '+' : ''}
                        {delta.toFixed(1)} pp
                      </span>
                    )}
                    {value == null ? '—' : percent(value)}
                  </b>
                  <small>
                    {localDate(t.start, zone, { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                    · <SetLabel name={t.pool} />
                  </small>
                  <small>{label}</small>
                  <span className="archiveBar" data-rate={!share}>
                    <i style={{ width: percent(value ?? 0) }} />
                  </span>
                  <ChevronRight size={16} />
                </AppLink>
              )
            })}
          {history.length > 6 && (
            <button className="archiveMore" onClick={() => expand(!expanded)}>
              {expanded ? 'Show fewer' : 'Show all ' + history.length + ' events'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export function StatsPage({ feed, saved, leaders, failed, where, change, go }: Props) {
  const { zone } = useClock()
  const [selected, setMode] = useState<Mode | undefined>()
  const mode =
    where.vs && (!selected || selected === 'players' || selected === 'share')
      ? 'rate'
      : (selected ?? (where.legend ? 'players' : 'rate'))
  const all = feed.events
  const view = useMemo(() => historyStats(all, where, zone), [all, where, zone])
  const options = useMemo(
    () =>
      [...new Set(all.flatMap((t) => t.rows.map((r) => r.code)))]
        .map(choice)
        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    [all],
  )
  const panel = useRef<HTMLDivElement>(null)
  const sets = [...new Set(all.map((e) => e.info.pool))].reverse()
  const types = [...new Set(all.map((e) => e.info.type))].sort()
  const filtered = !!(where.set || where.type || where.from || where.to)
  const reset = () => change({ legend: where.legend, vs: where.vs })
  useEffect(() => (import.meta.env.PROD ? watchUpdates() : undefined), [])
  const cardPoolField = (
    <Filter
      label="Card pool"
      options={[
        { value: '', label: 'All sets' },
        ...sets.map((value) => ({ value, label: value, suffix: setSuffix(value) })),
      ]}
      value={where.set ?? ''}
      active={!!where.set}
      onChange={(set) => change({ ...where, set: set || undefined })}
    />
  )
  const eventTypeField = (
    <Filter
      label="Event type"
      options={[
        { value: '', label: 'All event types' },
        ...types.map((value) => ({ value, label: formatLabel(value) })),
      ]}
      value={where.type ?? ''}
      active={!!where.type}
      onChange={(type) => change({ ...where, type: type || undefined })}
    />
  )
  const fromField = (
    <DatePicker
      prefix="From"
      value={where.from ?? ''}
      change={(from) =>
        change({
          ...where,
          from: from || undefined,
          to: where.to && from > where.to ? undefined : where.to,
        })
      }
    />
  )
  const toField = (
    <DatePicker
      prefix="To"
      value={where.to ?? ''}
      change={(to) =>
        change({
          ...where,
          to: to || undefined,
          from: to && where.from && to < where.from ? undefined : where.from,
        })
      }
    />
  )

  return (
    <>
      <Header go={go} current="stats" />
      <main className="wrap archive">
        <div className="archiveHeading">
          <h1>Legend stats</h1>
          <InfoTip label="About Legend stats">
            Completed solo Constructed events with published Legends, by local start date. Win rate
            counts draws and double losses. Byes and pending matches are excluded.
          </InfoTip>
          <span>
            {view.events.length} {view.events.length === 1 ? 'tournament' : 'tournaments'} ·{' '}
            {countLabel(view.matches)} matches
          </span>
          <FilterDrawer label="Filter stats" apply="Show stats" active={filtered} reset={reset}>
            <div>Card pool{cardPoolField}</div>
            <div>Event type{eventTypeField}</div>
            <div>From{fromField}</div>
            <div>To{toField}</div>
          </FilterDrawer>
        </div>
        {(feed.stale || failed) && (
          <p className="notice" role="status">
            Some archived results may be unavailable.
          </p>
        )}
        <div className="archiveFilters">
          {cardPoolField}
          {eventTypeField}
          {fromField}
          {toField}
          <button
            className="icon"
            title="Reset filters"
            aria-label="Reset filters"
            disabled={!filtered}
            onClick={reset}
          >
            <RotateCcw size={16} />
          </button>
        </div>
        {!view.rows.length ? (
          <p className="sheet archiveEmpty">
            No tournaments match these filters. <button onClick={reset}>Reset filters</button>
          </p>
        ) : (
          <div className="archiveGrid">
            <Rankings
              view={view}
              select={(legend) => {
                setMode('players')
                change({ ...where, legend, vs: undefined })
                if (window.matchMedia('(max-width: 940px)').matches)
                  panel.current?.scrollIntoView({ block: 'start' })
              }}
            />
            <div className="archiveRail" ref={panel}>
              <Results
                mode={mode}
                setMode={setMode}
                leaders={leaders}
                saved={saved}
                view={view}
                options={options}
                where={where}
                change={change}
              />
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  )
}
