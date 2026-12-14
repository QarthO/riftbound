import { useClock } from './useClock'
import { dayKey } from '../time'
import { AppLink } from './AppLink'
import { useEffect, useMemo, useState, useRef } from 'react'
import { ChevronRight, UserRound } from 'lucide-react'
import { Header, Footer } from './Header'
import { Filter } from './Filter'
import { FilterDrawer } from './FilterDrawer'
import { SearchBox } from './shared'
import { InfoTip } from './InfoTip'
import { legendName, Portrait } from '../legends'
import { lookupLegend } from '../legend-data'
import { record } from '../presentation'
import { directoryQuery } from '../directory-query'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useWindowTable, type ListColumn } from './useWindowTable'
import type { PlayerSummary } from '../players'
import { watchUpdates } from '../updates'
import './players.css'

type Item = Omit<PlayerSummary, 'aliases'>
const columns: ListColumn<Item>[] = [
  { accessorKey: 'name', header: 'Player' },
  { accessorKey: 'legend', header: 'Latest Legend' },
  { accessorKey: 'events', header: 'Events' },
  { accessorKey: 'total', header: 'Matches' },
  { accessorKey: 'wins', header: 'W–L–D' },
  { id: 'rate', header: 'Win rate' },
]
export function PlayersPage({ go }: { go: (tour: 'events' | 'worlds') => void }) {
  const { zone } = useClock()
  const [query, search] = useState('')
  const [event, pick] = useState('')
  const [legend, choose] = useState('')
  const [sort, order] = useState({ key: '', asc: false })
  const result = useInfiniteQuery(directoryQuery(query.trim(), event, legend, sort.key, sort.asc))
  const feed = result.data?.pages[0]
  const body = useRef<HTMLDivElement>(null)
  const items = useMemo(
    () => [...new Map(result.data?.pages.flatMap((p) => p.items).map((p) => [p.id, p])).values()],
    [result.data],
  )
  const table = useWindowTable(
    items,
    columns,
    (p) => p.id,
    body,
    58,
    result.hasNextPage && !result.isFetching && !result.isError && !result.isPlaceholderData
      ? result.fetchNextPage
      : undefined,
  )
  useEffect(() => (import.meta.env.PROD ? watchUpdates() : undefined), [])
  const legends = useMemo(
    () =>
      (feed?.legends ?? [])
        .map((code) => ({
          value: code,
          label: legendName(code),
          detail: lookupLegend(code)?.title,
          legend: code,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    [feed],
  )
  const tournamentField = (
    <Filter
      label="Tournament"
      value={event}
      active={!!event}
      onChange={pick}
      options={[
        { value: '', label: 'All tournaments' },
        ...(feed?.events ?? []).map((e) => ({
          value: e.id,
          label: e.name,
          detail: dayKey(e.start, zone),
        })),
      ]}
    />
  )
  const legendField = (
    <Filter
      label="Legend"
      value={legend}
      active={!!legend}
      onChange={choose}
      options={[{ value: '', label: 'All Legends' }, ...legends]}
    />
  )

  return (
    <>
      <Header go={go} current="players" />
      <main className="wrap playerIndex">
        <div className="playerHead">
          <h1>Players</h1>
          <InfoTip label="Player coverage">
            Includes archived UVS results. Inferred links require a unique handle and a qualifying
            finish.
          </InfoTip>
          <a className="browseLink" href="/players/page/1">
            Browse A–Z
          </a>
          <span>
            {feed?.total.toLocaleString('en-US') ?? '…'} players · {event ? 1 : feed?.events.length}{' '}
            {event || feed?.events.length === 1 ? 'event' : 'events'}
          </span>
        </div>
        {(feed?.stale || result.isError) && (
          <p className="notice" role="status">
            Some saved rosters may be unavailable.
          </p>
        )}
        <div className="playerFilters">
          <SearchBox label="Search name or Riot ID" value={query} set={search} />
          {tournamentField}
          {legendField}
          <FilterDrawer
            label="Filter players"
            apply="Show players"
            active={!!event || !!legend}
            reset={() => {
              pick('')
              choose('')
            }}
          >
            <div>Tournament{tournamentField}</div>
            <div>Legend{legendField}</div>
          </FilterDrawer>
        </div>
        <div className="sheet playerList">
          <div className="playerLine playerLabels">
            {table.headers.map(({ column: c }) => (
              <span key={c.id}>
                {c.id === 'legend' ? (
                  String(c.columnDef.header)
                ) : (
                  <button
                    onClick={() =>
                      order({ key: c.id, asc: sort.key === c.id ? !sort.asc : c.id === 'name' })
                    }
                  >
                    {String(c.columnDef.header)}
                    {sort.key === c.id ? (sort.asc ? ' ↑' : ' ↓') : ''}
                  </button>
                )}
              </span>
            ))}
          </div>
          <div
            ref={body}
            aria-busy={result.isFetching}
            style={{ paddingTop: table.before, paddingBottom: table.after }}
          >
            {table.rows.map(({ original: p }) => (
              <AppLink key={p.id} className="playerLine" href={'/players/' + p.id}>
                <span>
                  {p.legend ? <Portrait player={p} /> : <UserRound size={30} />}
                  <span>
                    <strong>{p.name}</strong>
                    {p.tag && <small>#{p.tag}</small>}
                  </span>
                </span>
                <span>{p.legend ? legendName(p.legend) : '—'}</span>
                <span>{p.events}</span>
                <span>{p.total}</span>
                <span>{p.total ? record(p) : '—'}</span>
                <b>{p.total ? ((p.wins * 100) / p.total).toFixed(1) + '%' : '—'}</b>
                <ChevronRight size={16} />
              </AppLink>
            ))}
          </div>
          {result.isPending ? (
            <div className="empty">Loading players…</div>
          ) : result.isError ? (
            <button className="playerMore" onClick={() => void result.refetch()}>
              Retry player search
            </button>
          ) : (
            !items.length && (
              <div className="empty">
                No players found.{' '}
                <button
                  className="raceLink"
                  onClick={() => {
                    search('')
                    pick('')
                    choose('')
                  }}
                >
                  Clear filters
                </button>
              </div>
            )
          )}
        </div>
        {result.hasNextPage && (
          <button
            className="playerMore"
            disabled={result.isFetching}
            onClick={() => void result.fetchNextPage()}
          >
            Show more players
          </button>
        )}
      </main>
      <Footer />
    </>
  )
}
