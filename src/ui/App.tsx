import { useStars } from './useStars'
import { useEffect, useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  Award,
  MapPin,
  RefreshCw,
  Star,
  UsersRound,
  Swords,
  ListOrdered,
  Crown,
  Trophy,
} from 'lucide-react'
import { fetchScores, scores, useScores } from '../data'
import { activePage, indexEvent, pages, type View, type LocationState } from '../presentation'
import { NA, EU, WORLDS, CN, displayDate, eventInfo } from '../events'
import { remember, Tour, EventPreview, OtherSchedule } from './Tour'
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
function Sync({ stale, checkedAt, id }: { stale: boolean; checkedAt: string; id: string }) {
  const client = useQueryClient()
  const [state, set] = useState('')
  const [age, ageTo] = useState(0)
  useEffect(() => {
    const tick = () => ageTo(Math.max(0, Math.floor((Date.now() - Date.parse(checkedAt)) / 60000)))
    tick()
    const t = setInterval(tick, 10000)
    return () => clearInterval(t)
  }, [checkedAt])
  useEffect(() => {
    if (state && state !== 'Refreshing') {
      const t = setTimeout(() => set(''), 2500)
      return () => clearTimeout(t)
    }
  }, [state])
  async function refresh() {
    set('Refreshing')
    try {
      const next = await fetchScores(true, id)
      const previous = client.getQueryData(scores(id).queryKey)
      client.setQueryData(scores(id).queryKey, next)
      set(
        next.stale
          ? 'Cached scores'
          : next.event.updatedAt === previous?.event.updatedAt
            ? 'Up to date'
            : 'Updated',
      )
    } catch {
      set('Refresh failed')
    }
  }
  return (
    <button
      className="refresh"
      onClick={refresh}
      disabled={state === 'Refreshing'}
      aria-label="Refresh scores"
      title="Refresh scores · live events checked about once a minute"
    >
      <span className={stale ? 'warn' : ''} aria-live="polite">
        {state || (stale ? 'Cached scores' : age ? 'Checked ' + age + 'm ago' : 'Up to date')}
      </span>
      <RefreshCw className={state === 'Refreshing' ? 'spin' : ''} size={16} />
    </button>
  )
}
export function App({
  where,
  change: go,
}: {
  where: LocationState
  change: (where: LocationState, reset?: boolean) => void
}) {
  const {
    event,
    stale,
    checkedAt,
    samples,
    qualifiers = [],
  } = useScores(where.tour ? WORLDS : where.event)
  const t = eventInfo(event)
  const tour = where.tour
  useEffect(() => {
    if (!tour) remember(t)
  }, [tour, t])
  const change = (next: LocationState, reset = false) =>
    go({ event: where.event, scope: where.scope, ...next }, reset)

  const announced = [WORLDS, CN].includes(t.id) && !t.url.includes('/events/')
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
  const prizePage = where.prizes ?? (t.id === EU ? 'best' : 'odds')
  const draft = tab === 'Prizes' && prizePage === 'draft'
  const odds = useQuery({
    queryKey: [
      'forecast',
      t.id,
      where.scope,
      event.updatedAt,
      event.matches.length,
      event.matches.filter((m) => m.result).length,
      info.standings?.number,
    ],
    enabled:
      typeof window !== 'undefined' &&
      !tour &&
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
      <Header go={(tour) => go({ tour }, true)} current={tour}>
        {!tour && !announced && t.id !== EU && (
          <Sync id={t.id} stale={stale} checkedAt={checkedAt} />
        )}
      </Header>
      {!tour && (
        <>
          {' '}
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
                <h1>{t.name}</h1>
                <div className="info">
                  <button onClick={() => v.navigate('Schedule')}>
                    <CalendarDays />
                    {displayDate(t)}
                  </button>
                  <a
                    href={
                      t.id === NA
                        ? 'https://maps.google.com/?q=Las+Vegas+Convention+Center'
                        : 'https://maps.google.com/?q=' + encodeURIComponent(t.city)
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin />
                    {t.city || 'Location pending'}
                  </a>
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
                    <button
                      key={p}
                      aria-current={tab === p ? 'page' : undefined}
                      onClick={(e) => {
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
                    </button>
                  )
                })}
            </div>
          </nav>
        </>
      )}
      <main className="wrap">
        {stale && !draft && !tour && (
          <div className="notice" role="status">
            Showing saved scores from{' '}
            {new Date(checkedAt).toLocaleString('en-US', {
              timeZone: 'America/Los_Angeles',
              timeZoneName: 'short',
            })}
            . We’ll retry automatically.
          </div>
        )}
        {!tour &&
          !draft &&
          (['Legends', 'Matches'].includes(tab) || (!info.latest && tab === 'Standings')) && (
            <Scope v={v} where={where} change={change} />
          )}
        {tour ? (
          <Tour page={tour} people={qualifiers} go={go} />
        ) : !info.latest && tab === 'Standings' ? (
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
      <Footer url={tour ? undefined : t.url} />
      {!tour && (where.player || where.match) && (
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
