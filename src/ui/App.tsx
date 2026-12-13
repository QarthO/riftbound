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
} from 'lucide-react'
import { fetchScores, scores, useScores } from '../data'
import { activePage, indexEvent, pages, type View, type LocationState } from '../presentation'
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
function Sync({ stale, checkedAt }: { stale: boolean; checkedAt: string }) {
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
      const next = await fetchScores(true)
      const previous = client.getQueryData(scores.queryKey)
      client.setQueryData(scores.queryKey, next)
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
  change,
}: {
  where: LocationState
  change: (where: LocationState, reset?: boolean) => void
}) {
  const { event, stale, checkedAt } = useScores()
  const stars = useStars()
  const info = useMemo(() => indexEvent(event), [event])
  const tab = activePage(where)
  const draft = tab === 'Standings' && where.prizes === 'draft'
  const odds = useQuery({
    queryKey: [
      'forecast',
      event.updatedAt,
      event.matches.length,
      event.matches.filter((m) => m.result).length,
      info.standings?.number,
    ],
    enabled:
      typeof window !== 'undefined' &&
      info.dayTwo.size > 0 &&
      ((tab === 'Standings' && !draft) || !!where.player),
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/forecast', { signal })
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
    openPrizes: (prizes, legend) =>
      change({ tab: 'Standings', prizes, legend }, !!where.player || tab !== 'Standings'),
    ...info,
    ...stars,
    compare: (legend, vs) =>
      change({ tab: 'Legends', legend, vs }, tab !== 'Legends' || !!where.match),
    openPlayer: (id) => change({ ...where, share: undefined, match: undefined, player: id }),
    openMatch: (id) => change({ ...where, share: undefined, player: undefined, match: id }),
    openRound: (round) => {
      if (tab === 'Standings' && !where.player && !where.match) {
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
          <div className="tools">
            <Sync stale={stale} checkedAt={checkedAt} />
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
      <div className="hero" hidden={draft}>
        <div className="wrap">
          <div className="heroTitle">
            <div className="eventLine">
              <span className="game">Riftbound</span>
              <span className={'liveTag' + (finished || stale ? ' ended' : '')}>
                <i />
                {finished ? 'Final' : stale ? 'Cached' : 'Live'}
              </span>
            </div>
            <h1>North American Regional Championships</h1>
            <div className="info">
              <button onClick={() => v.navigate('Schedule')}>
                <CalendarDays />
                Dec 11–13, 2026
              </button>
              <a
                href="https://maps.google.com/?q=Las+Vegas+Convention+Center"
                target="_blank"
                rel="noreferrer"
              >
                <MapPin />
                Las Vegas, NV
              </a>
              <button onClick={() => v.navigate('Players')}>
                <UsersRound />
                {event.players.length} players
              </button>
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
      <main className="wrap">
        {stale && !draft && (
          <div className="notice" role="status">
            Showing saved scores from{' '}
            {new Date(checkedAt).toLocaleString('en-US', {
              timeZone: 'America/Los_Angeles',
              timeZoneName: 'short',
            })}
            . We’ll retry automatically.
          </div>
        )}
        {tab === 'Standings' && where.prizes ? (
          <PrizeRace v={v} page={where.prizes} legend={where.legend} />
        ) : tab === 'Matches' ? (
          <Matches v={v} round={where.round} />
        ) : tab === 'Legends' ? (
          <Legends v={v} where={where} />
        ) : tab === 'Schedule' ? (
          <Schedule {...props} />
        ) : tab === 'Bracket' ? (
          <Bracket {...props} />
        ) : (
          <Directory key={tab} v={v} tab={tab} round={where.round} />
        )}
      </main>
      <footer className="wrap">
        <div>
          <a
            href="https://playriftbound.com/en-US/events/117670866933751199"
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
