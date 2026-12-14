import {
  Users,
  ChartNoAxesColumn,
  Earth,
  Trophy,
  Radio,
  ExternalLink,
  ChevronRight,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { overviewQuery } from '../overview-query'
import { pathFor } from '../paths'
import './tour.css'
export function Header({
  go,
  children,
  current,
}: {
  go: (tour: 'events' | 'worlds') => void
  children?: React.ReactNode
  current?: 'events' | 'players' | 'stats' | 'worlds'
}) {
  const { data: jump } = useQuery({
    ...overviewQuery,
    enabled: typeof window !== 'undefined',
    select: (data) => data.queue[0] ?? null,
  })
  const live = jump?.state === 'live'
  return (
    <header className="top">
      <div className="wrap">
        <a className="brand" href="/">
          <img src="/icon.svg" width="32" height="32" alt="" />
          Riftline
        </a>
        <button
          className="switchEvent"
          onClick={() => go('events')}
          aria-label="Browse tournaments"
          aria-current={current === 'events' ? 'page' : undefined}
        >
          <Earth size={16} />
          <span>Events</span>
        </button>
        <a
          href="/players"
          className="statsLink"
          aria-label="Players"
          aria-current={current === 'players' ? 'page' : undefined}
        >
          <Users size={17} />
          <span>Players</span>
        </a>
        <a
          href="/stats"
          aria-current={current === 'stats' ? 'page' : undefined}
          className="statsLink"
          aria-label="Legend stats"
        >
          <ChartNoAxesColumn size={17} />
          <span>Stats</span>
        </a>
        <button
          className="worldLink"
          aria-current={current === 'worlds' ? 'page' : undefined}
          onClick={() => go('worlds')}
        >
          <Trophy size={15} /> Worlds
        </button>
        <div className="tools">
          {children}
          {jump && (
            <a
              className="jumpEvent"
              data-live={live}
              href={pathFor({ event: jump.id })}
              title={jump.name + ' · ' + jump.city}
              aria-label={(live ? 'Live' : 'Up next') + ' · ' + jump.name + ' · ' + jump.city}
            >
              <b>{live ? 'Live' : 'Next'}</b>
              <span>
                {jump.city.split(',')[0] || jump.name}
                {live && jump.round ? ' · R' + jump.round : ''}
              </span>
              <ChevronRight size={14} />
            </a>
          )}
          <a
            className="stream"
            aria-label="Watch stream"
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
  )
}
export function Footer({ url = 'https://playriftbound.com/en-US/events' }: { url?: string }) {
  return (
    <footer className="wrap">
      <div>
        <a href={url} target="_blank" rel="noreferrer">
          Official event <ExternalLink size={12} />
        </a>
        <a href="/art/credits.txt">Art credits</a>
      </div>
      Riftline was created under Riot Games’ “Legal Jibber Jabber” policy using assets owned by Riot
      Games. Riot Games does not endorse or sponsor this project.
    </footer>
  )
}
