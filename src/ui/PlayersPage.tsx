import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, UserRound } from 'lucide-react'
import { Header, Footer } from './Header'
import { Filter } from './Filter'
import { SearchBox } from './shared'
import { InfoTip } from './InfoTip'
import { legendName, Portrait } from '../legends'
import { lookupLegend } from '../legend-data'
import { normalizeSearch, record } from '../presentation'
import { summarize, type PlayerFeed } from '../players'
import { watchUpdates } from '../updates'
import './players.css'

const pageSize = 40
const norm = (s: string) =>
  normalizeSearch(s)
    .normalize('NFD')
    .replace(/[\p{M}\s#]/gu, '')
export function PlayersPage({
  feed,
  failed,
  go,
}: {
  feed: PlayerFeed
  failed: boolean
  go: (tour: 'events' | 'worlds') => void
}) {
  const [query, search] = useState('')
  const [event, pick] = useState('')
  const [legend, choose] = useState('')
  const [limit, more] = useState(pageSize)
  useEffect(() => (import.meta.env.PROD ? watchUpdates() : undefined), [])
  const legends = useMemo(
    () =>
      [...new Set(feed.events.flatMap((e) => e.rows.flatMap((p) => p.legend ?? [])))]
        .map((code) => ({
          value: code,
          label: legendName(code),
          detail: lookupLegend(code)?.title,
          legend: code,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    [feed],
  )
  const rows = useMemo(
    () =>
      summarize(
        feed.events.filter((e) => !event || e.info.id === event),
        legend,
      )
        .sort(
          (a, b) =>
            b.events - a.events ||
            b.wins - a.wins ||
            b.total - a.total ||
            a.name.localeCompare(b.name, 'en') ||
            a.id.localeCompare(b.id),
        )
        .map((p) => ({ ...p, terms: p.aliases.map(norm) })),
    [feed, event, legend],
  )
  const term = norm(query)
  const shown = term
    ? rows.filter((p) => p.terms.some((name) => name.includes(term)) || p.id === query.trim())
    : rows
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
          <span>
            {shown.length.toLocaleString('en-US')} players · {event ? 1 : feed.events.length}{' '}
            {event || feed.events.length === 1 ? 'event' : 'events'}
          </span>
        </div>
        {(feed.stale || failed) && (
          <p className="notice" role="status">
            Some saved rosters may be unavailable.
          </p>
        )}
        <div className="playerFilters">
          <SearchBox
            label="Search name or Riot ID"
            value={query}
            set={(s) => {
              search(s)
              more(pageSize)
            }}
          />
          <Filter
            label="Tournament"
            value={event}
            active={!!event}
            onChange={(s) => {
              pick(s)
              more(pageSize)
            }}
            options={[
              { value: '', label: 'All tournaments' },
              ...feed.events.map((e) => ({
                value: e.info.id,
                label: e.info.name,
                detail: e.info.start.slice(0, 10),
              })),
            ]}
          />
          <Filter
            label="Legend"
            value={legend}
            active={!!legend}
            onChange={(s) => {
              choose(s)
              more(pageSize)
            }}
            options={[{ value: '', label: 'All Legends' }, ...legends]}
          />
        </div>
        <div className="sheet playerList">
          <div className="playerLine playerLabels">
            <span>Player</span>
            <span>Latest Legend</span>
            <span>Events</span>
            <span>Matches</span>
            <span>W–L–D</span>
            <span>Win rate</span>
          </div>
          {shown.slice(0, limit).map((p) => (
            <a key={p.id} className="playerLine" href={'/players/' + p.id}>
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
            </a>
          ))}
          {!shown.length && (
            <div className="empty">
              No players found.{' '}
              <button
                className="raceLink"
                onClick={() => {
                  search('')
                  pick('')
                  choose('')
                  more(pageSize)
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
        {shown.length > limit && (
          <button className="playerMore" onClick={() => more(limit + pageSize)}>
            Show more players
          </button>
        )}
      </main>
      <Footer />
    </>
  )
}
