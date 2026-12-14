import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState, useEffect } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Earth,
  ExternalLink,
  MapPin,
  Search,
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
import { legendArt, legendName, Portrait } from '../legends'
import type { Snapshot } from '../model'
import type { LocationState, View } from '../presentation'
import { progress } from '../presentation'
import { rankLegends, played, rateLabel } from '../legend-stats'
import './tour.css'

type Go = (next: LocationState, reset?: boolean) => void
type Place = {
  name: string
  admin1?: string
  country_code: string
  latitude: number
  longitude: number
}
const vegas: Place = {
  name: 'Las Vegas',
  admin1: 'Nevada',
  country_code: 'US',
  latitude: 36.17,
  longitude: -115.14,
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
function Finder({ go }: { go: Go }) {
  const [visited, restore] = useState<EventInfo[]>([])
  useEffect(() => {
    restore(recent())
  }, [])
  const [text, setText] = useState('')
  const [city, searchCity] = useState('')
  const [place, locate] = useState(vegas)
  const [date, from] = useState(() => new Date().toISOString().slice(0, 10))
  const [type, filter] = useState('')
  const [term, narrow] = useState('')
  const cityList = useQuery({
    queryKey: ['places', city],
    enabled: !!city,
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
  const query = useInfiniteQuery({
    queryKey: ['events', place.latitude, place.longitude, date, type],
    initialPageParam: '',
    enabled: !!date && typeof window !== 'undefined',
    queryFn: async ({ signal, pageParam }) => {
      const params = new URLSearchParams({
        lat: String(place.latitude),
        lng: String(place.longitude),
        from: date,
        after: pageParam,
        type,
      })
      const res = await fetch('/api/events?' + params, { signal })
      if (!res.ok) throw Error('Event finder unavailable')
      return (await res.json()) as { items: EventInfo[]; next: string | null }
    },
    getNextPageParam: (last) => last.next,
    staleTime: 120000,
  })
  const hits = query.data?.pages
    .flatMap((p) => p.items)
    .filter((t) => t.name.toLowerCase().includes(term.toLowerCase()))
  const invalid = /^https?:|^\d+$/i.test(text.trim()) && !riotId(text)
  return (
    <section className="finder">
      {!!visited.length && (
        <div className="recentEvents">
          <strong>Recently viewed</strong>
          {visited.map((t) => (
            <button key={t.id} onClick={() => go({ event: t.id }, true)}>
              {t.name}
            </button>
          ))}
        </div>
      )}
      <div className="dirTitle">
        <h2>Find a tournament</h2>
        <a href="https://playriftbound.com/en-US/events" target="_blank" rel="noreferrer">
          Riot event finder <ExternalLink size={13} />
        </a>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const id = riotId(text)
          if (id) go({ event: id }, true)
          else if (!invalid) searchCity(text.trim())
        }}
      >
        <label className="search">
          <Search size={16} />
          <input
            aria-label="City, Riot event link or ID"
            placeholder="City, Riot event link or ID"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              searchCity('')
            }}
          />
        </label>
        <button className="prizeLink" disabled={!text.trim() || invalid}>
          {riotId(text) ? 'Open event' : 'Find city'} <ArrowRight size={15} />
        </button>
      </form>
      {invalid && <p className="raceNote">Paste a PlayRiftbound event URL or its numeric ID.</p>}
      {city && (
        <div className="places" role="status">
          {cityList.isPending
            ? 'Finding cities…'
            : cityList.isError
              ? 'City lookup unavailable. Try a direct event link.'
              : cityList.data.length === 0
                ? 'No city found. Try another spelling.'
                : cityList.data.map((p, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        locate(p)
                        searchCity('')
                        setText('')
                        narrow('')
                      }}
                    >
                      <MapPin size={14} />
                      {placeLabel(p)}
                    </button>
                  ))}
        </div>
      )}
      <div className="near">
        <strong>
          <MapPin size={15} />
          {placeLabel(place)}
        </strong>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Cities by Open-Meteo
        </a>
      </div>
      <div className="tourFilters">
        <label>
          From{' '}
          <input
            type="date"
            aria-label="Events from"
            value={date}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <select aria-label="Tournament type" value={type} onChange={(e) => filter(e.target.value)}>
          <option value="">All event types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {formatLabel(t)}
            </option>
          ))}
        </select>
        <label className="search">
          <Search size={16} />
          <input
            placeholder="Filter loaded events"
            aria-label="Filter loaded events"
            value={term}
            onChange={(e) => narrow(e.target.value)}
          />
        </label>
      </div>
      <p className="raceNote">
        Choose an earlier date for past events. Riot lists nearby events in date order. Unlisted
        tournaments need a direct link.
      </p>
      <div className="sheet tourList">
        {!date ? (
          <p>Choose a start date.</p>
        ) : query.isPending ? (
          <p role="status">Finding tournaments…</p>
        ) : query.isError ? (
          <button onClick={() => void query.refetch()}>Riot search unavailable. Retry</button>
        ) : !hits?.length ? (
          <p>No matching tournaments in these results.</p>
        ) : null}
        {hits?.map((t) => (
          <button key={t.id} onClick={() => go({ event: t.id }, true)}>
            <time>{displayDate(t)}</time>
            <span>
              <strong>{t.name}</strong>
              <small>
                {t.city} · {formatLabel(t.type)} · {formatLabel(t.format)}
                {t.team ? ' · 2v2' : ''}
              </small>
            </span>
            <span>
              {t.registered}
              {t.capacity ? ' / ' + t.capacity : ''} registered
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      {query.hasNextPage && (
        <button
          className="more"
          disabled={query.isFetchingNextPage}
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
      <p className="raceNote">
        Eight invitations per region. These players reached the regional quarterfinals. Attendance
        and any passed-down invites are subject to Riot confirmation.
      </p>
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
                <button key={p.id} onClick={() => go({ event: id, player: p.id }, true)}>
                  <Portrait player={p} size={32} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{legendName(p.legend)}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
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
export function Tour({ go, people, page }: { go: Go; people: Roster; page: 'events' | 'worlds' }) {
  return (
    <div className="tour">
      <div className="tourNav">
        <button aria-pressed={page === 'events'} onClick={() => go({ tour: 'events' }, true)}>
          <Earth size={17} /> Tournaments
        </button>
        <button aria-pressed={page === 'worlds'} onClick={() => go({ tour: 'worlds' }, true)}>
          <Trophy size={17} /> Worlds
        </button>
      </div>
      {page === 'events' ? (
        <>
          <div className="dirTitle">
            <h2>Championship circuit</h2>
            <button className="raceLink" onClick={() => go({ tour: 'worlds' }, true)}>
              {people.length} Worlds spots earned <ChevronRight size={14} />
            </button>
          </div>
          <div className="circuit">
            {[
              [CN, 'Guangzhou', 'ogn-255'],
              [WORLDS, 'Shanghai', 'ven-143'],
              [NA, 'Las Vegas', 'rad-149'],
              [EU, 'Stuttgart', 'ven-155'],
            ].map(([id, city, art]) => {
              const t = featured[id]
              return (
                <button key={id} onClick={() => go({ event: id }, true)}>
                  <img alt="" src={legendArt(art)} />
                  <span>
                    {id === NA || id === EU
                      ? 'Final'
                      : new Date().toISOString().slice(0, 10) < t.start
                        ? 'Upcoming'
                        : 'View event'}{' '}
                    · {t.pool}
                  </span>
                  <b>{city}</b>
                  <strong>
                    {id === WORLDS
                      ? 'World Showcase'
                      : id === CN
                        ? 'China Regional'
                        : id === NA
                          ? 'North America Regional'
                          : 'European Regional'}
                  </strong>
                  <time>
                    {t.date} <ArrowRight size={16} />
                  </time>
                </button>
              )
            })}
          </div>
          <Finder go={go} />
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
            {t.id === WORLDS
              ? 'Players get early access to Legacy and bring three decks with no shared domains. Each deck plays three Swiss rounds, then the Top 4 play with their designated playoff decks.'
              : t.id === CN
                ? 'The last eight World Showcase invitations are decided in Guangzhou. The preview uses earlier Radiance events. Local bans and the field can change the results.'
                : 'Pairings and standings will appear here when Riot publishes them.'}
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
            {t.pool} form <ArrowRight size={16} />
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
            {top.length
              ? 'Highest win rates with at least 10 matches across the selected events.'
              : 'No comparable Legend results yet for this card pool and format.'}
          </p>
        </section>
      </div>
      {t.id === WORLDS && <Qualified people={people} go={go} />}
    </>
  )
}
export function OtherSchedule({ v, bracket = false }: { v: View; bracket?: boolean }) {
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
        <CalendarDays size={15} /> {displayDate(t)} · {t.city} · {formatLabel(t.format)}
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
                    ? displayDate({ ...t, date: undefined, start: r.startedAt })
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
