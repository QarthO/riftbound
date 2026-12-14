import { AppLink } from './AppLink'
import { boardGroups, EventBoard, Tier } from './EventBoard'
import { useEffect, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, Shuffle, Trophy } from 'lucide-react'
import { CN, EU, NA, WORLDS, featured, compactName } from '../events'
import { legendName, Portrait } from '../legends'
import { pathFor } from '../paths'
import { statsUrl } from '../stats'
import type { LocationState } from '../presentation'
import type { Listing, Overview } from '../overview'
import { overviewQuery } from '../overview-query'
import { restoreView, watchUpdates } from '../updates'
import { countLabel } from './legend-numbers'
import { localDate, clockTime, dayKey } from '../time'
import { useClock } from './useClock'
import { Header, Footer } from './Header'
import { Tour } from './Tour'
import './hub.css'

type Go = (next: LocationState) => void
function Worlds({ qualifiers }: { qualifiers: Overview['qualifiers'] }) {
  return (
    <section className="worldTrack sheet">
      <AppLink href="/worlds" className="trackTitle">
        <span>
          <Trophy size={14} /> {qualifiers.length} of 24 qualified
        </span>
        <h2>Road to Worlds</h2>
      </AppLink>
      <AppLink className="trackFinal" href={pathFor({ event: WORLDS })}>
        Shanghai · {featured[WORLDS].date}
        <ArrowRight size={14} />
      </AppLink>
      <div className="trackRegions">
        {[NA, EU, CN].map((id, i) => {
          const count = qualifiers.filter((p) => p.event === id).length
          return (
            <AppLink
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
            </AppLink>
          )
        })}
      </div>
    </section>
  )
}
function EventList({ items, past = false }: { items: Listing[]; past?: boolean }) {
  const { zone, today } = useClock()
  return (
    <section className="hubList">
      <div className="hubHeading">
        <h2>{past ? 'Recent results' : 'On the schedule'}</h2>
        {!past && (
          <AppLink href="/events">
            All events <ArrowRight size={14} />
          </AppLink>
        )}
      </div>
      <div className="sheet">
        {items.map((t) => {
          return (
            <AppLink key={t.id} href={t.id.startsWith('uvs-') ? t.url : pathFor({ event: t.id })}>
              <time dateTime={t.start}>
                {localDate(t.start, zone, { month: 'short' })}
                <b>{localDate(t.start, zone, { day: 'numeric' })}</b>
              </time>
              <span>
                <strong title={t.name}>{compactName(t)}</strong>
                <small>
                  <Tier item={t} />
                  {!past && dayKey(t.start, zone) === today && (
                    <b className="todayLabel">Today · </b>
                  )}
                  {[t.city, t.pool, !past && !t.date && clockTime(t.start, zone)]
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
            </AppLink>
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
              <AppLink key={i} className="sheet" href={statsUrl({ legend: f.code, vs: f.vs })}>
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
              </AppLink>
            ),
        )}
      </div>
    </section>
  )
}
export function Dashboard({ data }: { data: Overview }) {
  const { zone, today } = useClock()
  const { later } = boardGroups(data.queue, zone, today)
  return (
    <div className="dashboard">
      <div className="hubLead">
        <Worlds qualifiers={data.qualifiers} />
        <EventBoard queue={data.queue} />
      </div>
      <div className="hubLists">
        <EventList past items={data.recent.slice(0, 4)} />
        <EventList items={later.slice(0, 4)} />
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
        {page !== 'worlds' && (
          <h1 className="srHeading">
            {page === 'events'
              ? 'Riftbound tournament finder and schedule'
              : 'Riftline · Live Riftbound scores and tournament results'}
          </h1>
        )}
        {isError && <p className="notice">Showing saved tournaments</p>}
        {page ? (
          <Tour
            page={page}
            go={go}
            people={data.qualifiers}
            circuit={data.circuit}
            queue={data.queue}
          />
        ) : (
          <Dashboard data={data} />
        )}
      </main>
      <Footer />
    </>
  )
}
