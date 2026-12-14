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
  ArrowLeft,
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
import {
  statsUrl,
  statsSubject,
  historyStats,
  type StatsFeed,
  type StatsSearch,
  type StatsView,
} from '../stats'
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
function useColumnSort<K extends string>(
  columns: Record<K, string>,
  initial: NoInfer<K>,
  ascending?: NoInfer<K>,
) {
  const [sort, order] = useState<K>(initial)
  const [desc, reverse] = useState(initial !== ascending)
  function heading(key: K) {
    const Icon = sort !== key ? ChevronsUpDown : desc ? ArrowDown : ArrowUp
    return (
      <th aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'}>
        <button
          onClick={() => {
            order(key)
            reverse(key === sort ? !desc : key !== ascending)
          }}
        >
          {columns[key]}
          <Icon size={13} />
        </button>
      </th>
    )
  }
  return { sort, desc, heading }
}

type Ranked = { row: StatsView['rows'][number]; rank: number }
const rankColumns: ListColumn<Ranked>[] = [
  { accessorKey: 'rank' },
  { id: 'legend', accessorFn: (r) => r.row.code },
  { id: 'entries', accessorFn: (r) => r.row.entries },
  { id: 'matches', accessorFn: (r) => played(r.row) },
  { id: 'record', accessorFn: (r) => recordLabel(r.row) },
  { id: 'rate', accessorFn: (r) => winRate(r.row) },
]
function Rankings({
  view,
  select,
  where,
}: {
  where: StatsSearch
  view: StatsView
  select: (code: string) => void
}) {
  const [search, query] = useState('')
  const [min, minimum] = useState('0')
  const { sort, desc, heading } = useColumnSort(columns, 'rate')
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
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                  e.preventDefault()
                  select(row.code)
                }}
              >
                <td>{value(row) == null ? '—' : rank}</td>
                <td>
                  <a
                    href={statsUrl({ ...where, legend: row.code, vs: undefined })}
                    aria-label={'View history for ' + legendTitle(row.code)}
                    aria-current={row.code === view.code ? 'page' : undefined}
                  >
                    <Portrait player={{ legend: row.code }} size={36} />
                    <span>
                      {legendName(row.code)}
                      <small>{lookupLegend(row.code)?.title ?? row.code}</small>
                    </span>
                  </a>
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

const matchupColumns = { name: 'Opponent', matches: 'Matches', record: 'W–L–D', rate: 'Win rate' }

function Matchups({
  legend,
  open,
  paired,
}: {
  legend: StatsView['legend']
  open: (code: string) => void
  paired: boolean
}) {
  const [query, search] = useState('')
  const { sort, desc, heading } = useColumnSort(matchupColumns, 'matches', 'name')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [sort, desc, query])
  if (paired) return null
  const term = normalizeSearch(query)
  const rows = [...(legend?.opponents ?? [])]
    .filter(([code]) => normalizeSearch(legendTitle(code) + ' ' + code).includes(term))
    .sort(([a, x], [b, y]) => {
      const names = legendTitle(a).localeCompare(legendTitle(b), 'en')
      const diff =
        sort === 'name'
          ? names
          : sort === 'matches'
            ? played(x) - played(y)
            : sort === 'rate'
              ? (winRate(x) ?? 0) - (winRate(y) ?? 0)
              : x.wins - y.wins || y.losses - x.losses || x.draws - y.draws
      return (desc ? -diff : diff) || played(y) - played(x) || names
    })
  if (!legend?.opponents.size)
    return <p className="archiveEmpty">No published matchups for this selection.</p>
  return (
    <>
      <div className="matchupSearch">
        <SearchBox label="Search opponents" value={query} set={search} />
      </div>
      <div className="archiveMatchups" ref={list}>
        <table aria-label="Legend matchups">
          <thead>
            <tr>
              {heading('name')}
              {heading('matches')}
              {heading('record')}
              {heading('rate')}
            </tr>
          </thead>
          <tbody>
            {rows.map(([code, t]) => (
              <tr key={code} onClick={() => open(code)}>
                <td>
                  <button aria-label={'View matchup against ' + legendTitle(code)}>
                    <Portrait player={{ legend: code }} size={28} />
                    <span>
                      {legendName(code)}
                      <small>{recordLabel(t)}</small>
                    </span>
                  </button>
                </td>
                <td>{countLabel(played(t))}</td>
                <td>{recordLabel(t)}</td>
                <td>
                  <strong>{rateLabel(t)}</strong>
                  <ChevronRight size={14} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="archiveEmpty">
            No matching opponents. <button onClick={() => search('')}>Clear search</button>
          </p>
        )}
      </div>
    </>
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
    setMode(opponent || mode === 'opponents' ? 'opponents' : 'players')
    expand(false)
  }
  function tab(next: Mode, label: string) {
    return (
      <button
        aria-pressed={mode === next}
        onClick={() => {
          if (vs) change({ ...where, vs: undefined })
          setMode(next)
          expand(false)
        }}
      >
        {label}
      </button>
    )
  }
  const showHistory = mode === 'share' || mode === 'rate' || !!vs
  const share = mode === 'share'
  const timeline = history.map((item) => ({
    ...item,
    value: share ? item.row.entries / item.event.field : winRate(item.stats),
  }))
  const detail = vs ? 'vs ' + legendTitle(vs) : (lookupLegend(code)?.title ?? code)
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
        <Filter
          label="Legend history"
          className="archivePick"
          value={code}
          options={options}
          onChange={(value) => choose(value, vs === value ? code : vs)}
        />
        <p title={detail}>{detail}</p>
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
        {tab('players', 'Top players')}
        {tab('rate', 'Win rate')}
        {tab('share', 'Field share')}
        {tab('opponents', 'Matchups')}
        {mode === 'players' && <RankingInfo />}
      </div>
      {mode === 'opponents' && (
        <Matchups key={code} legend={legend} paired={!!vs} open={(other) => choose(code, other)} />
      )}
      {vs && (
        <div className="matchupActions">
          <button onClick={() => choose(code)}>
            <ArrowLeft size={16} />
            All matchups
          </button>
          <button aria-label="Swap Legends" onClick={() => choose(vs, code)}>
            <ArrowLeftRight size={16} />
            Swap sides
          </button>
        </div>
      )}
      {mode === 'players' &&
        (leaders ? (
          <TopPlayers saved={saved} compact rows={leaders.rows} code={code} stale={leaders.stale} />
        ) : (
          <p className="archiveEmpty">Player rankings unavailable</p>
        ))}
      {showHistory && (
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
  const mode = where.vs ? 'opponents' : (selected ?? (where.legend ? 'players' : 'rate'))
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
          <h1 className={where.legend ? 'selectedLegendTitle' : undefined}>
            {statsSubject(where)}
          </h1>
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
              where={where}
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
        {!where.legend && !filtered && view.rows.length > 0 && (
          <details className="browseIndex">
            <summary>Browse Legends A–Z</summary>
            <div className="browseGrid">
              {view.rows
                .filter((row) => played(row))
                .sort((a, b) => legendTitle(a.code).localeCompare(legendTitle(b.code), 'en'))
                .map(({ code }) => (
                  <AppLink key={code} href={statsUrl({ legend: code })}>
                    {legendTitle(code)}
                  </AppLink>
                ))}
            </div>
          </details>
        )}
      </main>
      <Footer />
    </>
  )
}
