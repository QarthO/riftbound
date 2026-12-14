import { compactName } from '../events'
import { useClock } from './useClock'
import { shortDate, clockTime, dayKey, localDate } from '../time'
import { PlayerProfileLink } from './shared'
import { AppLink } from './AppLink'
import { Circuit, EventBoard, Tier } from './EventBoard'
import { useWindowTable, type ListColumn } from './useWindowTable'
import { Combobox } from '@base-ui/react/combobox'
import { DatePicker } from './DatePicker'
import { SetLabel } from './SetLabel'
import { Filter } from './Filter'
import { FilterDrawer } from './FilterDrawer'
import { type Listing } from '../overview'
import { pathFor } from '../paths'
import { finderQuery } from '../overview-query'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  ArrowRight,
  RotateCcw,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  MapPin,
  Search,
  X,
  Trophy,
} from 'lucide-react'
import {
  validId,
  NA,
  EU,
  CN,
  WORLDS,
  featured,
  formatLabel,
  displayDate,
  worldsSource,
  inviteSource,
  stageLabel,
  type EventInfo,
} from '../events'
import { legendName, Portrait } from '../legends'
import type { Snapshot } from '../model'
import type { LocationState, View } from '../presentation'
import { progress } from '../presentation'
import { rankLegends, played, rateLabel } from '../legend-stats'
import './tour.css'

const eventColumns: ListColumn<EventInfo>[] = [
  { accessorKey: 'start', header: 'Date' },
  { accessorKey: 'name', header: 'Event' },
  { accessorKey: 'city', header: 'Location' },
  { accessorKey: 'format', header: 'Format' },
  { accessorKey: 'registered', header: 'Players' },
]
type Go = (next: LocationState, reset?: boolean) => void
type Place = {
  name: string
  admin1?: string
  country_code: string
  latitude: number
  longitude: number
}
const types = [
  'REGIONAL',
  'WORLD_CHAMPIONSHIP',
  'CONTINENTAL',
  'SUMMONER_SKIRMISH',
  'CHALLENGE_SERIES',
  'NEXUS_CUP',
  'NEXUS_NIGHT',
  'PRE_RIFT',
  'LEARN_TO_PLAY',
  'OPEN_PLAY',
  'SHOWDOWN_SERIES',
  'CONVENTION_EVENT',
  'SIDE_EVENT',
]
export function riotId(input: string) {
  const text = input.trim()
  if (/^\d{16,20}$/.test(text)) return text
  return text.match(
    /^https?:\/\/(?:events\.|www\.)?playriftbound\.com\/(?:[a-z-]+\/)?events\/(\d{16,20})(?:[/?#]|$)/i,
  )?.[1]
}
const placeLabel = (p: Place) => [p.name, p.admin1, p.country_code].filter(Boolean).join(', ')
const recentsKey = 'riftline.recent'
function recent(): EventInfo[] {
  try {
    return JSON.parse(localStorage.getItem(recentsKey) ?? '[]').filter((t: EventInfo) =>
      validId(t.id),
    )
  } catch {
    return []
  }
}
export function remember(info: EventInfo) {
  if (featured[info.id]) return
  try {
    localStorage.setItem(
      recentsKey,
      JSON.stringify([info, ...recent().filter((t) => t.id !== info.id)].slice(0, 8)),
    )
  } catch {
    /* private mode */
  }
}
type Suggestion = { label: string; detail: string; event?: string; place?: Place }
export function Finder({ go, queue }: { go: Go; queue: Listing[] }) {
  const [visited, restore] = useState<EventInfo[]>([])
  useEffect(() => {
    restore(recent())
  }, [])
  const [text, setText] = useState('')
  const [city, searchCity] = useState('')
  const direct = riotId(text)
  const invalid = /^https?:|^\d+$/i.test(text.trim()) && !direct
  const name = invalid || direct ? '' : text.trim()
  useEffect(() => {
    const timer = setTimeout(() => searchCity(name), 200)
    return () => clearTimeout(timer)
  }, [name])
  const [place, locate] = useState<Place>()
  const [selectedDate, from] = useState<string>()
  const [type, filter] = useState('')
  const { today, zone } = useClock()
  const date = selectedDate ?? today
  const cityList = useQuery({
    queryKey: ['places', city],
    enabled: city.length >= 2 && city === name,
    staleTime: 3600000,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await fetch(
        'https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&name=' +
          encodeURIComponent(city),
        { signal },
      )
      if (!res.ok) throw Error('Lookup unavailable')
      return ((await res.json()).results ?? []) as Place[]
    },
  })
  const query = useInfiniteQuery(
    finderQuery({
      zone: date && zone !== 'UTC' ? zone : undefined,
      latitude: place?.latitude,
      longitude: place?.longitude,
      date: date || (place ? '2025-01-01' : ''),
      type,
      q: (place && name ? city : name) || undefined,
    }),
  )
  const body = useRef<HTMLTableSectionElement>(null)
  const events = useMemo(
    () => [...new Map(query.data?.pages.flatMap((p) => p.items).map((t) => [t.id, t])).values()],
    [query.data],
  )
  const pendingTerm = place != null && name !== city
  const busy = query.isPlaceholderData || query.isPending || pendingTerm
  const table = useWindowTable(
    events,
    eventColumns,
    (t) => t.id,
    body,
    54,
    query.hasNextPage && !busy && !query.isFetching && !query.isError
      ? query.fetchNextPage
      : undefined,
  )
  const suggestions: Suggestion[] = direct
    ? [{ label: 'Open tournament', detail: direct, event: direct }]
    : invalid
      ? []
      : [
          ...(name.length >= 2 && city === name ? (cityList.data ?? []) : []).map((place) => ({
            place,
            label: placeLabel(place),
            detail: 'Search nearby',
          })),
          ...(name
            ? [
                ...new Map(
                  [...Object.values(featured), ...(busy ? [] : events)].map((t) => [t.id, t]),
                ).values(),
              ]
                .filter((t) => t.name.toLowerCase().includes(name.toLowerCase()))
                .slice(0, 6)
            : visited
          ).map((t) => ({ event: t.id, label: t.name, detail: name ? t.city : 'Recently viewed' })),
        ]
  const waiting = name.length >= 2 && (city !== name || cityList.isPending)
  const startingFromField = <DatePicker value={date} change={from} />
  const tournamentTypeField = (
    <Filter
      label="Tournament type"
      value={type}
      onChange={filter}
      active={!!type}
      options={[
        { value: '', label: 'All event types' },
        ...types.map((value) => ({ value, label: formatLabel(value) })),
      ]}
    />
  )

  return (
    <section className="finder">
      <div className="dirTitle">
        <h2>Tournament finder</h2>
        <a href="https://playriftbound.com/en-US/events" target="_blank" rel="noreferrer">
          Riot event finder <ExternalLink size={13} />
        </a>
      </div>
      <div className="tourFilters">
        <Combobox.Root<Suggestion>
          items={suggestions}
          filter={null}
          autoHighlight
          value={null}
          inputValue={text}
          onInputValueChange={(value, details) => {
            if (details.reason !== 'item-press') setText(value)
          }}
          onValueChange={(item) => {
            if (item?.event) {
              if (item.event.startsWith('uvs-'))
                window.location.assign(
                  'https://locator.riftbound.uvsgames.com/events/' + item.event.slice(4),
                )
              else go({ event: item.event }, true)
            }
            if (item?.place) {
              searchCity('')
              locate(item.place)
              setText('')
            }
          }}
        >
          <div className="search placeSearch">
            <Search size={16} />
            <Combobox.Input
              aria-label="City, Riot event link or ID"
              placeholder="Search events, cities or paste a Riot link"
            />
            <Combobox.Clear aria-label="Clear location search">
              <X size={15} />
            </Combobox.Clear>
          </div>
          <Combobox.Portal>
            <Combobox.Positioner
              className="filterPosition"
              sideOffset={6}
              align="start"
              collisionPadding={8}
            >
              <Combobox.Popup className="filterMenu locationMenu">
                <Combobox.Empty className="noOptions">
                  {invalid
                    ? 'Paste a PlayRiftbound link or event ID.'
                    : name.length < 2
                      ? 'Type at least two letters to find a city.'
                      : waiting
                        ? 'Finding cities…'
                        : cityList.isError
                          ? 'City lookup unavailable. Try a Riot link.'
                          : 'No cities or events found.'}
                </Combobox.Empty>
                <Combobox.List className="filterOptions">
                  {(item: Suggestion, i: number) => (
                    <Combobox.Item className="filterOption" key={item.event ?? i} value={item}>
                      {item.place ? <MapPin size={16} /> : <ArrowRight size={16} />}
                      <span>
                        {item.label}
                        <small>{item.detail}</small>
                      </span>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
        {startingFromField}
        {tournamentTypeField}
        <FilterDrawer
          label="Filter events"
          apply="Show events"
          active={!!type || date !== today}
          reset={() => {
            from(undefined)
            filter('')
          }}
        >
          <div>Starting from{startingFromField}</div>
          <div>Tournament type{tournamentTypeField}</div>
        </FilterDrawer>
        <button
          className="icon"
          title="Reset filters"
          aria-label="Reset filters"
          disabled={!place && !text && !type && date === today}
          onClick={() => {
            locate(undefined)
            setText('')
            from(undefined)
            filter('')
          }}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="finderScope">
        {place ? (
          <button
            onClick={() => locate(undefined)}
            aria-label="Clear location"
            title="Clear location"
          >
            <MapPin size={14} />
            <span>{placeLabel(place)}</span> · 100 mi <X size={14} />
          </button>
        ) : (
          <span>Tracked events</span>
        )}
        <small role="status">
          {query.data?.pages.some((p) => p.stale)
            ? 'Saved results'
            : query.isPlaceholderData || pendingTerm || query.isFetchingNextPage
              ? 'Updating…'
              : query.isPending
                ? ''
                : events.length + (query.hasNextPage ? '+' : '') + ' shown'}
        </small>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Cities by Open-Meteo
        </a>
      </div>
      <div className="sheet finderList" aria-busy={busy}>
        <table aria-label="Tournaments">
          <thead>
            <tr>
              {table.headers.map(({ column }) => (
                <th key={column.id}>{String(column.columnDef.header)}</th>
              ))}
            </tr>
          </thead>
          <tbody ref={body}>
            {table.before > 0 && <tr aria-hidden="true" style={{ height: table.before }} />}
            {table.rows.map(({ original: t }) => {
              const archived = t.id.startsWith('uvs-')
              const live = queue.some((item) => item.id === t.id && item.state === 'live')
              const onToday = dayKey(t.start, zone) === today
              const city = t.city || 'Online / TBA'
              const format = formatLabel(t.format) + (t.team ? ' · 2v2' : '')
              return (
                <tr
                  key={t.id}
                  style={{ height: 54 }}
                  onClick={() => {
                    if (!busy) {
                      if (archived) window.location.assign(t.url)
                      else go({ event: t.id }, true)
                    }
                  }}
                >
                  <td>
                    <time
                      dateTime={t.start}
                      className={live ? 'liveLabel' : onToday ? 'todayLabel' : undefined}
                    >
                      {live ? '● Live' : onToday ? 'Today' : shortDate(t.start, zone)}
                    </time>
                    <small>
                      {t.date
                        ? localDate(t.start, zone, { year: 'numeric' })
                        : clockTime(t.start, zone)}
                    </small>
                  </td>
                  <td>
                    <AppLink
                      title={t.name}
                      href={archived ? t.url : pathFor({ event: t.id })}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (busy) e.preventDefault()
                      }}
                    >
                      {compactName(t)}
                    </AppLink>
                    <small>
                      <Tier item={t} />
                      {formatLabel(t.type)}
                      <span>
                        {' '}
                        · {city} · {format}
                      </span>
                    </small>
                  </td>
                  <td title={city}>{city}</td>
                  <td title={format}>{format}</td>
                  <td>
                    {t.registered ?? '—'}
                    {t.capacity ? <small> / {t.capacity}</small> : null}
                    <ChevronRight size={14} />
                  </td>
                </tr>
              )
            })}
            {table.after > 0 && <tr aria-hidden="true" style={{ height: table.after }} />}
          </tbody>
        </table>
        {query.isPending ? (
          <div role="status" className="eventSkeleton" aria-label="Finding tournaments">
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        ) : query.isError ? (
          <button className="more" onClick={() => void query.refetch()}>
            Riot search unavailable. Retry
          </button>
        ) : !events.length && !query.hasNextPage ? (
          <p className="empty">No matching tournaments in these results.</p>
        ) : null}
      </div>
      <a className="raceLink" href="/events/page/1">
        Browse all tracked events →
      </a>
      {query.hasNextPage && (
        <button
          className="more"
          disabled={busy || query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Loading…' : 'Load more events'}
        </button>
      )}
    </section>
  )
}

type Roster = NonNullable<Snapshot['qualifiers']>
export function Qualified({ people, go }: { people: Roster; go: Go }) {
  return (
    <section className="qualifiers">
      <div className="dirTitle">
        <h2>
          World Showcase <small>{people.length} / 24</small>
        </h2>
        <a href={inviteSource} target="_blank" rel="noreferrer">
          Qualification rules <ExternalLink size={14} />
        </a>
      </div>
      <p className="raceNote">Top 8 per region · Attendance subject to Riot confirmation.</p>
      <div className="regions">
        {[EU, NA, CN].map((id) => {
          const region = featured[id]
          const qualified = people
            .filter((p) => p.event === id)
            .sort((a, b) => a.player.name.localeCompare(b.player.name, 'en'))
          return (
            <section className="sheet" key={id}>
              <button
                className="regionTitle"
                onClick={() =>
                  go({ event: id, tab: qualified.length ? 'Bracket' : 'Standings' }, true)
                }
              >
                {region.city.split(',')[0]} <small>{qualified.length} / 8</small>
                <ChevronRight size={16} />
              </button>
              {qualified.map(({ player: p }) => (
                <div className="qualifiedPlayer" key={p.id}>
                  <button onClick={() => go({ event: id, player: p.id }, true)}>
                    <Portrait player={p} size={32} />
                    <span>
                      <strong>{p.name}</strong>
                      <small>{legendName(p.legend)}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                  <PlayerProfileLink p={p} />
                </div>
              ))}
              {!qualified.length && (
                <div className="pendingRegion">
                  <Trophy size={32} />
                  <b>{region.date}</b>
                  <span>Waiting for results</span>
                  <button className="raceLink" onClick={() => go({ event: id }, true)}>
                    Open event <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </section>
          )
        })}
      </div>
    </section>
  )
}
export function Tour({
  go,
  people,
  page,
  circuit,
  queue,
}: {
  go: Go
  people: Roster
  page: 'events' | 'worlds'
  circuit: Listing[]
  queue: Listing[]
}) {
  return (
    <div className="tour">
      {page === 'events' ? (
        <>
          <div className="eventBoards">
            <EventBoard queue={queue} />
            <Circuit items={circuit} spots={people.length} />
          </div>
          <Finder go={go} queue={queue} />
        </>
      ) : (
        <>
          <div className="worldLead">
            <span>Shanghai · January 22–23, 2027</span>
            <h1>Road to Worlds</h1>
            <p>Three decks per player. Nine Swiss rounds. Four playoff spots.</p>
            <button className="prizeLink" onClick={() => go({ event: WORLDS }, true)}>
              World Showcase preview <ArrowRight size={16} />
            </button>
          </div>
          <Qualified people={people} go={go} />
        </>
      )}
    </div>
  )
}

export function EventPreview({ v, people, go }: { v: View; people: Roster; go: Go }) {
  const t = v.info
  const book = v.legends()
  const top = rankLegends(book)
    .filter((row) => played(row) >= 10)
    .slice(0, 5)
  return (
    <>
      <div className="eventPreview">
        <section>
          <h2>{v.event.status === 'UNSTARTED' ? 'Tournament preview' : 'Event overview'}</h2>
          <p>
            {t.id === WORLDS ? (
              <>
                <SetLabel name={t.pool} /> · Three decks per player · No shared domains
              </>
            ) : t.id === CN ? (
              <>
                Eight Worlds invitations · <SetLabel name={t.pool} />
              </>
            ) : (
              'Awaiting pairings'
            )}
          </p>
          <p>
            {formatLabel(t.format)} · {t.team ? '2v2' : '1v1'}
            {t.swiss ? ' · ' + t.swiss + ' Swiss rounds' : ''}
            {t.cut ? ' · Top ' + t.cut : ''}
            {t.capacity ? ' · Capacity ' + t.capacity : ''}
          </p>
          <a className="raceLink" href={t.url} target="_blank" rel="noreferrer">
            Official details <ExternalLink size={14} />
          </a>
          {t.id === CN && (
            <button className="prizeLink" onClick={() => go({ tour: 'worlds' }, true)}>
              See Worlds qualifiers <Trophy size={15} />
            </button>
          )}
        </section>
        <section className="sheet rail">
          <button className="railTitle" onClick={() => v.navigate('Legends')}>
            <SetLabel name={t.pool}> form</SetLabel>
            <ArrowRight size={16} />
          </button>
          {top.map((row) => (
            <button
              className="metaLine"
              key={row.code}
              onClick={() => go({ event: t.id, tab: 'Legends', legend: row.code }, true)}
            >
              <Portrait player={{ legend: row.code }} size={30} />
              <b>{legendName(row.code)}</b>
              <small>{played(row)} matches</small>
              <strong>{rateLabel(row)}</strong>
            </button>
          ))}
          <p className="raceNote">
            {top.length ? 'Win rate · 10+ matches' : 'No matching results yet.'}
          </p>
        </section>
      </div>
      {t.id === WORLDS && <Qualified people={people} go={go} />}
    </>
  )
}
export function OtherSchedule({ v, bracket = false }: { v: View; bracket?: boolean }) {
  const { zone } = useClock()
  const t = v.info
  const rounds = v.event.rounds.filter((r) => !bracket || r.stage === 3)
  return (
    <section>
      <div className="dirTitle">
        <h2>{bracket ? 'Playoffs' : 'Schedule'}</h2>
        <a href={t.id === WORLDS ? worldsSource : t.url} target="_blank" rel="noreferrer">
          Official event <ExternalLink size={14} />
        </a>
      </div>
      <p className="raceNote">
        <CalendarDays size={15} /> {displayDate(t, zone)} · {t.city} · {formatLabel(t.format)}
        {t.swiss ? ' · ' + t.swiss + ' Swiss rounds' : ''}
        {t.cut ? ' · Top ' + t.cut : ''}
      </p>
      <div className="sheet tourList">
        {!rounds.length && (
          <p>
            {bracket && !t.cut
              ? 'No elimination bracket listed.'
              : 'Round times and pairings have not been published.'}
          </p>
        )}
        {rounds.map((r) => {
          const matches = v.event.matches.filter((m) => m.round === r.number)
          const counts = progress(matches)
          return (
            <div key={r.number}>
              <button onClick={() => v.openRound(r.number)}>
                <time>
                  {r.startedAt
                    ? displayDate({ ...t, date: undefined, start: r.startedAt }, zone)
                    : 'Time pending'}
                </time>
                <strong>
                  {stageLabel(v.event, r.number)} · R{r.number}
                </strong>
                <span>
                  {counts.reported} / {counts.total} reported
                </span>
                <ChevronRight size={16} />
              </button>
              {bracket &&
                matches.map((m) => (
                  <button key={m.id} onClick={() => v.openMatch(m.id)}>
                    <span>{v.players.get(m.a)?.name}</span>
                    <b>
                      {m.scoreA} – {m.scoreB}
                    </b>
                    <span>{v.players.get(m.b ?? '')?.name ?? 'Bye'}</span>
                    <ChevronRight size={16} />
                  </button>
                ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
