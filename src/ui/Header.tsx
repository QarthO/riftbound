import {
  Users,
  ChartNoAxesColumn,
  Earth,
  Trophy,
  ChevronDown,
  Radio,
  ExternalLink,
} from 'lucide-react'
import { Share } from './shared'
import './tour.css'
export function Header({
  go,
  children,
  stats = false,
  players = false,
}: {
  go: (tour: 'events' | 'worlds') => void
  children?: React.ReactNode
  stats?: boolean
  players?: boolean
}) {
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
        >
          <Earth size={16} />
          <span>Events</span>
          <ChevronDown size={14} />
        </button>
        <a
          href="/players"
          className="statsLink"
          aria-label="Players"
          aria-current={players ? 'page' : undefined}
        >
          <Users size={17} />
          <span>Players</span>
        </a>
        <a
          href="/stats"
          aria-current={stats ? 'page' : undefined}
          className="statsLink"
          aria-label="Legend stats"
        >
          <ChartNoAxesColumn size={17} />
          <span>Stats</span>
        </a>
        <button className="worldLink" onClick={() => go('worlds')}>
          <Trophy size={15} /> Worlds
        </button>
        <div className="tools">
          {children}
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
