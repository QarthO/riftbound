import { EventBoard, Tier, isToday } from './EventBoard'
import { useEffect, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  MapPin,
  Shuffle,
  Trophy,
  Users,
} from 'lucide-react'
import { CN, EU, NA, WORLDS, featured, displayDate } from '../events'
import { legendName, Portrait } from '../legends'
import { pathFor } from '../paths'
import { statsUrl } from '../stats'
import type { LocationState } from '../presentation'
import type { Listing, Overview } from '../overview'
import { overviewQuery } from '../overview-query'
import { restoreView, watchUpdates } from '../updates'
import { countLabel } from './legend-numbers'
import { SetLabel } from './SetLabel'
import { Header, Footer } from './Header'
import { Tour } from './Tour'
import './hub.css'

type Go = (next: LocationState) => void
function Spotlight({ item, day }: { item: Listing; day: number }) {
  return (
    <a className="spotlight sheet" href={pathFor({ event: item.id })}>
      <span className="spotStatus">{isToday(item, day) ? 'Today · Up next' : 'Up next'}</span>
      <h1>{item.name}</h1>
      <div className="spotInfo">
        <span>
          <CalendarDays size={15} />
          {displayDate(item)}
          {!item.date && ' UTC'}
        </span>
        {item.city && (
          <span>
            <MapPin size={15} />
            {item.city}
          </span>
        )}
      </div>
      <div className="spotFoot">
        <strong>
          Open event <ArrowRight size={16} />
        </strong>
        {item.registered != null && (
          <span>
            <Users size={15} />
            {item.registered}
            {item.capacity ? ' / ' + item.capacity : ''}
          </span>
        )}
        {item.pool !== 'Unknown' && (
          <span>
            <SetLabel name={item.pool} />
          </span>
        )}
      </div>
    </a>
  )
}
function Worlds({ qualifiers }: { qualifiers: Overview['qualifiers'] }) {
  return (
    <section className="worldTrack sheet">
      <a href="/worlds" className="trackTitle">
        <Trophy size={22} />
        <h2>Road to Worlds</h2>
        <ChevronRight size={18} />
      </a>
      <div className="trackCount">
        <b>
          {qualifiers.length} <small>/ 24</small>
        </b>{' '}
        qualified
      </div>
      {[NA, EU, CN].map((id, i) => {
        const count = qualifiers.filter((p) => p.event === id).length
        return (
          <a
            key={id}
            className="trackRegion"
            href={pathFor({ event: id, tab: count ? 'Bracket' : 'Standings' })}
          >
            {['North America', 'Europe', 'China'][i]}
            <span aria-hidden="true">
              {Array.from({ length: 8 }, (_, n) => (
                <i key={n} data-filled={n < count} />
              ))}
            </span>
            <b>{count}/8</b>
          </a>
        )
      })}
      <a className="trackFinal" href={pathFor({ event: WORLDS })}>
        Shanghai · {featured[WORLDS].date}
        <ArrowRight size={14} />
      </a>
    </section>
  )
}
function EventList({
  items,
  day,
  past = false,
}: {
  items: Listing[]
  day: number
  past?: boolean
}) {
  return (
    <section className="hubList">
      <div className="hubHeading">
        <h2>{past ? 'Recent results' : 'On the schedule'}</h2>
        {!past && (
          <a href="/events">
            All events <ArrowRight size={14} />
          </a>
        )}
      </div>
      <div className="sheet">
        {items.map((t) => {
          const date = new Date(t.start)
          return (
            <a key={t.id} href={t.id.startsWith('uvs-') ? t.url : pathFor({ event: t.id })}>
              <time dateTime={t.start}>
                {date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' })}
                <b>{date.getUTCDate()}</b>
              </time>
              <span>
                <strong title={t.name}>{t.name}</strong>
                <small>
                  <Tier item={t} />
                  {!past && isToday(t, day) && <b className="todayLabel">Today · </b>}
                  {[t.city, t.pool, !past && !t.date && date.toISOString().slice(11, 16) + ' UTC']
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              {t.winner ? (
                <span className="winnerLine">
                  <Portrait player={t.winner} size={30} />
                  <span>
                    <b title={t.winner.name}>{t.winner.name}</b>
                    <small>Final · {t.winner.score}</small>
                  </span>
                </span>
              ) : (
                <small className="listCount">
                  {t.state === 'live'
                    ? 'Live'
                    : t.registered != null
                      ? t.registered + (past ? ' players' : ' registered')
                      : t.pool}
                </small>
              )}
              <ChevronRight size={15} />
            </a>
          )
        })}
        {!items.length && (
          <p className="empty">{past ? 'No published results yet' : 'No more events scheduled'}</p>
        )}
      </div>
    </section>
  )
}
function Highlights({ data }: { data: Overview }) {
  const [offset, shuffle] = useState(0)
  const { stats, day } = data
  const solo = stats.facts.filter((f) => !f.vs)
  const pairs = stats.facts.filter((f) => f.vs)
  if (!solo.length) return null
  const pick = day + offset
  const first = solo[pick % solo.length]
  const second = pairs.length ? pairs[pick % pairs.length] : undefined
  const rest = solo.filter((f) => f.code !== first.code && f.code !== second?.code)
  const last = rest[(pick + 3) % rest.length]
  return (
    <section className="spotStats">
      <div className="hubHeading">
        <h2>Legend spotlight</h2>
        <small>
          {stats.events} events · {countLabel(stats.matches)} matches
        </small>
        <button aria-label="Shuffle stats" onClick={() => shuffle(offset + 1)}>
          <Shuffle size={15} />
          Shuffle
        </button>
      </div>
      <div>
        {[first, second, last].map(
          (f, i) =>
            f && (
              <a key={i} className="sheet" href={statsUrl({ legend: f.code, vs: f.vs })}>
                <span className="spotPortrait">
                  <Portrait player={{ legend: f.code }} size={46} />
                  {f.vs && <Portrait player={{ legend: f.vs }} size={32} />}
                </span>
                <span>
                  <strong>
                    {legendName(f.code)}
                    {f.vs && ' vs ' + legendName(f.vs)}
                  </strong>
                  <small>
                    {i === 2
                      ? 'Tournament entries'
                      : 'Win rate · ' + f.matches.toLocaleString('en-US') + ' matches'}
                  </small>
                </span>
                <b>
                  {i === 2 ? countLabel(f.entries) : ((f.wins / f.matches) * 100).toFixed(1) + '%'}
                </b>
              </a>
            ),
        )}
      </div>
    </section>
  )
}
export function Dashboard({ data }: { data: Overview }) {
  const [focus, ...later] = data.queue
  return (
    <div className="dashboard">
      <div className="hubLead">
        {focus?.state === 'live' ? (
          <EventBoard queue={data.queue} day={data.day} />
        ) : focus ? (
          <Spotlight item={focus} day={data.day} />
        ) : (
          <a href="/events" className="spotlight sheet">
            <h1>Riftbound events</h1>Browse tournaments →
          </a>
        )}
        <Worlds qualifiers={data.qualifiers} />
      </div>
      <div className="hubLists">
        <EventList day={data.day} past items={data.recent.slice(0, 4)} />
        <EventList day={data.day} items={later.filter((t) => t.state !== 'live').slice(0, 4)} />
      </div>
      <Highlights data={data} />
    </div>
  )
}
export function Hub({ page, go }: { page?: 'events' | 'worlds'; go: Go }) {
  const { data, isError } = useSuspenseQuery(overviewQuery)
  useEffect(() => {
    restoreView()
    return import.meta.env.PROD ? watchUpdates() : undefined
  }, [])
  return (
    <>
      <Header current={page} go={(tour) => go({ tour })} />
      <main className="wrap">
        {isError && <p className="notice">Showing saved tournaments</p>}
        {page ? (
          <Tour
            page={page}
            go={go}
            people={data.qualifiers}
            circuit={data.circuit}
            queue={data.queue}
            day={data.day}
          />
        ) : (
          <Dashboard data={data} />
        )}
      </main>
      <Footer />
    </>
  )
}
