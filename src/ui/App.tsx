import { useEffect, useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  ExternalLink,
  MapPin,
  RefreshCw,
  Star,
  Radio,
  UsersRound,
  Swords,
  ListOrdered,
  Crown,
  Trophy,
  Earth,
  ChevronDown,
} from 'lucide-react'
import { fetchScores, scores, useScores } from '../data'
import { activePage, indexEvent, pages, type View, type LocationState } from '../presentation'
import { NA, EU, WORLDS, CN, displayDate, eventInfo } from '../events'
import { remember, Tour, EventPreview, OtherSchedule } from './Tour'
import { Scope } from './Scope'
import { Share } from './shared'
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
  Bracket: Trophy,
  Following: Star,
}
const STORAGE = 'riftline.na26.stars'
function useStars() {
  const [saved, set] = useState<Set<string>>(new Set())
  useEffect(() => {
    function read() {
      try {
        const list: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? '[]')
        if (Array.isArray(list)) set(new Set(list.filter((id) => typeof id === 'string')))
      } catch {
        /* private browsing */
      }
    }
    read()
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [])
  return {
    saved,
    toggle: (id: string) => {
      const next = new Set(saved)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      set(next)
      try {
        localStorage.setItem(STORAGE, JSON.stringify([...next]))
      } catch {
        /* keep in memory */
      }
    },
  }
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
      title="Refresh scores · source checked about once a minute"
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
  const info = useMemo(() => indexEvent(event, samples, where.scope), [event, samples, where.scope])
  const tab = activePage(where)
  const draft = t.id === NA && tab === 'Standings' && where.prizes === 'draft'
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
      t.id === NA &&
      info.dayTwo.size > 0 &&
      ((tab === 'Standings' && !draft) || !!where.player),
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/forecast?scope=' + encodeURIComponent(where.scope ?? ''), {
        signal,
      })
      if (!response.ok) throw Error('Forecast unavailable')
      const result: { updatedAt: string; forecast: Forecast | null } = await response.json()
      if (result.updatedAt !== event.updatedAt) throw Error('Waiting for latest scores')
      return result.forecast
    },
    refetchInterval: 75000,
  })
  const v: View = {
    forecast: odds.data,
    forecastFailed: odds.isError,
    openPrizes:
      t.id === NA
        ? (prizes, legend) =>
            change({ tab: 'Standings', prizes, legend }, !!where.player || tab !== 'Standings')
        : undefined,
    ...info,
    ...stars,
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
      <header className="top">
        <div className="wrap">
          <a className="brand" href="/">
            <img src="/icon.svg" width="32" height="32" alt="" />
            Riftline
          </a>
          <button
            className="switchEvent"
            onClick={() => go({ tour: 'events' }, true)}
            aria-label="Browse tournaments"
          >
            <Earth size={16} />
            <span>Events</span>
            <ChevronDown size={14} />
          </button>
          <button className="worldLink" onClick={() => go({ tour: 'worlds' }, true)}>
            <Trophy size={15} /> Worlds
          </button>
          <div className="tools">
            {!tour && !announced && t.id !== EU && (
              <Sync id={t.id} stale={stale} checkedAt={checkedAt} />
            )}
            <Share />
            <a
              className="stream"
              target="_blank"
              href="https://www.twitch.tv/riftbound"
              rel="noreferrer"
            >
              <Radio size={17} /> Watch<span> stream</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </div>
      </header>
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
          <nav aria-label="Tournament">
            <div className="wrap">
              {pages.map((p) => {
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
        ) : tab === 'Standings' && where.prizes && t.id === NA ? (
          <PrizeRace v={v} page={where.prizes} legend={where.legend} />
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
      <footer className="wrap">
        <div>
          <a
            href={tour ? 'https://playriftbound.com/en-US/events' : t.url}
            target="_blank"
            rel="noreferrer"
          >
            Official event <ExternalLink size={12} />
          </a>
          <a href="/art/credits.txt">Art credits</a>
        </div>
        Riftline was created under Riot Games’ “Legal Jibber Jabber” policy using assets owned by
        Riot Games. Riot Games does not endorse or sponsor this project.
      </footer>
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
