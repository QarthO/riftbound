import { AppLink } from './AppLink'
import { BottomSheet } from './BottomSheet'
import { Link, useRouter } from '@tanstack/react-router'
import {
  House,
  Menu,
  Users,
  ChartNoAxesColumn,
  Earth,
  Trophy,
  Radio,
  ExternalLink,
  ChevronRight,
} from 'lucide-react'
import { Drawer } from '@base-ui/react/drawer'
import { useQuery } from '@tanstack/react-query'
import { overviewQuery } from '../overview-query'
import { compactName } from '../events'
import { pathFor } from '../paths'
import './tour.css'
function Nav({
  to,
  event,
  ...props
}: React.ComponentPropsWithoutRef<'a'> & { to: '/' | '/players' | '/stats'; event?: string }) {
  const router = useRouter({ warn: false })
  if (!router) return <a {...props} href={event ? pathFor({ event }) : to} />
  if (to === '/')
    return (
      <Link
        {...props}
        to="/"
        search={event ? { event } : {}}
        preload={event ? false : 'intent'}
        activeOptions={{ exact: true }}
      />
    )
  return <Link {...props} to={to} />
}
export function Header({
  go,
  current,
}: {
  go: (tour: 'events' | 'worlds') => void
  current?: 'events' | 'players' | 'stats' | 'worlds' | 'tournament' | 'information'
}) {
  const { data: jump } = useQuery({
    ...overviewQuery,
    enabled: typeof window !== 'undefined',
    select: (data) => data.queue[0] ?? null,
  })
  const router = useRouter({ warn: false })
  const live = jump?.state === 'live'
  const links = (
    <>
      <Nav to="/" className="homeLink" aria-current={!current ? 'page' : undefined}>
        <House size={18} />
        Home
      </Nav>
      <a
        href="/events"
        className="switchEvent"
        onMouseEnter={() => void router?.preloadRoute({ to: '/', search: { tour: 'events' } })}
        onFocus={() => void router?.preloadRoute({ to: '/', search: { tour: 'events' } })}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
          e.preventDefault()
          go('events')
        }}
        aria-label="Browse tournaments"
        aria-current={current === 'events' ? 'page' : undefined}
      >
        <Earth size={16} />
        <span>Events</span>
      </a>
      <Nav
        to="/players"
        className="statsLink"
        aria-label="Players"
        aria-current={current === 'players' ? 'page' : undefined}
      >
        <Users size={17} />
        <span>Players</span>
      </Nav>
      <Nav
        to="/stats"
        aria-current={current === 'stats' ? 'page' : undefined}
        className="statsLink"
        aria-label="Legend stats"
      >
        <ChartNoAxesColumn size={17} />
        <span>Stats</span>
      </Nav>
      <a
        href="/worlds"
        className="worldLink"
        aria-current={current === 'worlds' ? 'page' : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
          e.preventDefault()
          go('worlds')
        }}
      >
        <Trophy size={15} /> Worlds
      </a>
    </>
  )
  return (
    <header className="top">
      <div className="wrap">
        {current === 'tournament' && (
          <Drawer.Root swipeDirection="down">
            <Drawer.Trigger aria-label="Main menu" className="siteMenu">
              <Menu size={20} />
            </Drawer.Trigger>
            <BottomSheet title="Riftline" closeLabel="Close menu">
              <nav className="drawerNav" aria-label="Main">
                {links}
              </nav>
            </BottomSheet>
          </Drawer.Root>
        )}
        <Nav className="brand" to="/">
          <img src="/icon.svg" width="32" height="32" alt="" />
          Riftline
        </Nav>
        <nav aria-label="Main" className="siteNav" data-event={current === 'tournament'}>
          {links}
        </nav>
        <div className="tools">
          {jump && (
            <Nav
              className="jumpEvent"
              data-live={live}
              to="/"
              event={jump.id}
              title={jump.name + ' · ' + jump.city}
              aria-label={(live ? 'Live' : 'Up next') + ' · ' + jump.name + ' · ' + jump.city}
            >
              <b>{live ? 'Live' : 'Next'}</b>
              <span>{compactName(jump)}</span>
              {live && jump.round ? <em>R{jump.round}</em> : null}
              <ChevronRight size={14} />
            </Nav>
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
export function Footer({
  url = 'https://playriftbound.com/en-US/events',
  venue,
}: {
  url?: string
  venue?: { label: string; mapUrl: string }
}) {
  return (
    <footer className="wrap">
      <div>
        <AppLink href="/about">About</AppLink>
        <AppLink href="/privacy">Privacy</AppLink>
        <AppLink href="/terms">Terms of use</AppLink>
        <a href="/privacy#removal">Data removal</a>
        <a href={url} target="_blank" rel="noreferrer">
          Official event <ExternalLink size={12} />
        </a>
        <a href="/art/credits.txt">Art credits</a>
        {venue && (
          <details>
            <summary>Venue address</summary>
            <a href={venue.mapUrl} target="_blank" rel="noreferrer">
              {venue.label}
            </a>
          </details>
        )}
      </div>
      Riftline was created under Riot Games’ “Legal Jibber Jabber” policy using assets owned by Riot
      Games. Riot Games does not endorse or sponsor this project.
    </footer>
  )
}
