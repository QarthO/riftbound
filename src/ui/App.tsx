import { eventLegendSummary } from '../seo'
import { pathFor } from '../paths'
import { useClock } from './useClock'
import { useStars } from './useStars'
import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  Award,
  MapPin,
  Star,
  UsersRound,
  Swords,
  ListOrdered,
  Crown,
  Trophy,
} from 'lucide-react'
import { forecastKey, useScores } from '../data'
import { activePage, indexEvent, pages, type View, type LocationState } from '../presentation'
import { NA, EU, compactName, displayDate, eventInfo } from '../events'
import { remember, EventPreview, OtherSchedule } from './Tour'
import { Scope } from './Scope'
import { Header, Footer } from './Header'
import { Legends } from './Legends'
import { Matches } from './Matches'
import { Directory } from './Directory'
import { Detail } from './Detail'
import { Schedule } from './Schedule'
import { PrizeRace } from './PrizeRace'
import type { Forecast } from '../prizes'
import { Bracket } from './Bracket'
const navIcons = {
  Matches: Swords,
  Standings: ListOrdered,
  Players: UsersRound,
  Legends: Crown,
  Schedule: CalendarDays,
  Prizes: Award,
  Bracket: Trophy,
  Following: Star,
}
export function App({
  where,
  change: go,
}: {
  where: LocationState
  change: (where: LocationState, reset?: boolean) => void
}) {
  const { event, stale, checkedAt, samples, qualifiers = [] } = useScores(where.event)
  const t = eventInfo(event)
  const location = event.venue?.label ?? t.city
  useEffect(() => {
    remember(t)
  }, [t])
  const change = (next: LocationState, reset = false) =>
    go({ event: t.id, scope: where.scope, ...next }, reset)

  const { zone } = useClock()
  const future = event.status === 'UNSTARTED'
  const stars = useStars()
  const follows = useMemo(() => {
    const saved = new Set(stars.saved)
    for (const p of event.players) if (p.profileId && saved.has(p.profileId)) saved.add(p.id)
    return {
      saved,
      toggle: (id: string) => {
        const p = event.players.find((p) => p.id === id)
        stars.toggle(stars.saved.has(id) ? id : (p?.profileId ?? id))
      },
    }
  }, [event, stars])
  const info = useMemo(() => indexEvent(event, samples, where.scope), [event, samples, where.scope])
  const hasPrizes = t.id === NA || t.id === EU
  const requested = activePage(where)
  const tab = requested === 'Prizes' && !hasPrizes ? 'Standings' : requested
  const legendSummary = useMemo(
    () => (tab === 'Legends' ? eventLegendSummary(event) : null),
    [event, tab],
  )
  const prizePage = where.prizes ?? (t.id === EU ? 'best' : 'odds')
  const draft = tab === 'Prizes' && prizePage === 'draft'
  const odds = useQuery({
    queryKey: forecastKey(event, where.scope),
    enabled:
      typeof window !== 'undefined' &&
      hasPrizes &&
      info.dayTwo.size > 0 &&
      ((tab === 'Prizes' && !draft && prizePage !== 'rewards') || !!where.player),
    queryFn: async ({ signal }) => {
      const response = await fetch(
        '/api/forecast?event=' + t.id + '&scope=' + encodeURIComponent(where.scope ?? ''),
        {
          signal,
        },
      )
      if (!response.ok) throw Error('Forecast unavailable')
      const result: { updatedAt: string; forecast: Forecast | null } = await response.json()
      if (result.updatedAt !== event.updatedAt) throw Error('Waiting for latest scores')
      return result.forecast
    },
    refetchInterval: event.status === 'COMPLETED' ? false : 75000,
  })
  const v: View = {
    forecast: odds.data,
    forecastFailed: odds.isError,
    openPrizes: hasPrizes
      ? (prizes, legend) =>
          change({ tab: 'Prizes', prizes, legend }, !!where.player || tab !== 'Prizes')
      : undefined,
    ...info,
    ...follows,
    compare: (legend, vs) =>
      change({ tab: 'Legends', legend, vs }, tab !== 'Legends' || !!where.match),
    openPlayer: (id) => change({ ...where, share: undefined, match: undefined, player: id }),
    openMatch: (id) => change({ ...where, share: undefined, player: undefined, match: id }),
    openRound: (round) => {
      if (
        tab === 'Standings' &&
        !where.player &&
        !where.match &&
        info.rounds.get(round)?.standings.length
      ) {
        change({ tab, round: round === info.standings?.number ? undefined : round })
      } else {
        change({ tab: 'Matches', round }, true)
      }
    },
    navigate: (t) => change({ tab: t }, true),
  }
  const props = { event, openRound: v.openRound, openPlayer: v.openPlayer, openMatch: v.openMatch }
  const finished = event.status === 'COMPLETED'
  return (
    <>
      <Header current="tournament" go={(tour) => go({ tour }, true)} />
      <div className="hero" hidden={draft}>
        <div className="wrap">
          <div className="heroTitle">
            <div className="eventLine">
              <span className="game">Riftbound</span>
              <span className={'liveTag' + (finished || stale || future ? ' ended' : '')}>
                <i />
                {finished
                  ? 'Final'
                  : stale
                    ? 'Cached'
                    : future
                      ? 'Upcoming'
                      : event.status === 'IN_PROGRESS'
                        ? 'Live'
                        : event.status}
              </span>
            </div>
            <h1 title={t.name}>{compactName(t)}</h1>
            <div className="info">
              <button onClick={() => v.navigate('Schedule')}>
                <CalendarDays />
                {displayDate(t, zone)}
              </button>
              {location ? (
                <a
                  className={event.venue ? 'venueAddress' : undefined}
                  href={'https://maps.google.com/?q=' + encodeURIComponent(location)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin />
                  {location}
                </a>
              ) : (
                <span>
                  <MapPin />
                  Location pending
                </span>
              )}
              {!!event.players.length && (
                <button onClick={() => v.navigate('Players')}>
                  <UsersRound />
                  {event.players.length}{' '}
                  {t.team && !future ? 'teams' : future ? 'registered' : 'players'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <nav className="tournamentTabs" aria-label="Tournament">
        <div className="wrap">
          {pages
            .filter((p) => p !== 'Prizes' || hasPrizes)
            .map((p) => {
              const Icon = navIcons[p]
              return (
                <a
                  href={pathFor({
                    event: t.id,
                    tab: p === 'Standings' ? undefined : p,
                    scope: where.scope,
                  })}
                  key={p}
                  aria-current={tab === p ? 'page' : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                    e.preventDefault()
                    v.navigate(p)
                    e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
                  }}
                >
                  <Icon
                    aria-hidden="true"
                    size={18}
                    fill={p === 'Following' && stars.saved.size ? 'currentColor' : 'none'}
                  />
                  {p}
                  {p === 'Following' && !!stars.saved.size && <span>{stars.saved.size}</span>}
                </a>
              )
            })}
        </div>
      </nav>
      <main className="wrap">
        {stale && !draft && (
          <div className="notice" role="status">
            Showing saved scores from{' '}
            {new Date(checkedAt).toLocaleString('en-US', {
              timeZone: zone,
              timeZoneName: 'short',
            })}
            . We’ll retry automatically.
          </div>
        )}
        {legendSummary && (
          <section className="eventLegendSummary">
            <h2>
              {t.name} · {future ? 'Legend preview' : 'Legend results'}
            </h2>
            <p>{legendSummary}</p>
          </section>
        )}
        {!draft &&
          (['Legends', 'Matches'].includes(tab) || (!info.latest && tab === 'Standings')) && (
            <Scope v={v} where={where} change={change} />
          )}
        {!info.latest && tab === 'Standings' ? (
          <EventPreview v={v} people={qualifiers} go={change} />
        ) : tab === 'Prizes' ? (
          <PrizeRace v={v} page={prizePage} legend={where.legend} />
        ) : tab === 'Matches' ? (
          <Matches v={v} round={where.round} />
        ) : tab === 'Legends' ? (
          <Legends key={where.scope ?? 'same'} v={v} where={where} />
        ) : tab === 'Schedule' ? (
          t.id === NA ? (
            <Schedule {...props} />
          ) : (
            <OtherSchedule v={v} />
          )
        ) : tab === 'Bracket' ? (
          t.cut === 8 && info.latest ? (
            <Bracket {...props} />
          ) : (
            <OtherSchedule v={v} bracket />
          )
        ) : (
          <Directory key={tab} v={v} tab={tab} round={where.round} />
        )}
      </main>
      <Footer url={t.url} />
      {(where.player || where.match) && (
        <Detail
          key={where.player || where.match}
          v={v}
          where={where}
          close={() => change({ ...where, share: undefined, player: undefined, match: undefined })}
        />
      )}
    </>
  )
}
