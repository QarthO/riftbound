import { origin } from '../site'
import { Link, useRouter } from '@tanstack/react-router'
import { readPath } from '../paths'
import { parseLocation } from '../presentation'
import { statsSearch } from '../stats'
import { featured } from '../events'

// Convert public links back to the router's internal search state. Leave
// external archives, downloads, and modified clicks to the browser.
export function AppLink({
  href,
  ...props
}: React.ComponentPropsWithoutRef<'a'> & { href: string }) {
  const router = useRouter({ warn: false })
  if (!router || !href.startsWith('/') || href.startsWith('//') || props.target || props.download)
    return <a {...props} href={href} />
  const url = readPath(new URL(href, origin))
  const query = Object.fromEntries(url.searchParams)
  if (url.pathname === '/') {
    const search = parseLocation(query)
    // Hovering a local tournament must never trigger a new Riot lookup.
    const preload = !search.event || featured[search.event] ? 'intent' : false
    return (
      <Link
        {...props}
        to="/"
        search={search}
        preload={preload}
        preloadDelay={180}
        activeOptions={{ exact: true }}
      />
    )
  }
  if (url.pathname === '/about' || url.pathname === '/privacy' || url.pathname === '/terms')
    return <Link {...props} to={url.pathname} hash={url.hash.slice(1)} />
  if (url.pathname === '/stats') return <Link {...props} to="/stats" search={statsSearch(query)} />
  if (url.pathname === '/players') return <Link {...props} to="/players" />
  const player = url.pathname.match(/^\/players\/([^/]+)$/)
  if (player)
    return (
      <Link
        {...props}
        to="/players/$playerId"
        params={{ playerId: decodeURIComponent(player[1]) }}
        preloadDelay={200}
      />
    )
  return <a {...props} href={href} />
}
