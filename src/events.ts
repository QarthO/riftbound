import type { Tournament } from './model'

export const NA = '117670866933751199'
export const EU = 'stuttgart'
export const CN = 'guangzhou'
export const WORLDS = 'worlds'
export const validId = (id: string) => [EU, CN, WORLDS].includes(id) || /^\d{16,20}$/.test(id)
export const official = (id: string) => 'https://playriftbound.com/en-US/events/' + id
export const worldsSource =
  'https://playriftbound.com/en-us/news/organizedplay/riftbound-world-showcase/'
export const inviteSource =
  'https://playriftbound.com/en-us/news/organizedplay/regional-championships-competitive-integrity-prizing/'
export const banSource =
  'https://playriftbound.com/en-us/news/announcements/radiance-ban-list-updates-effective-november-23-2026/'
export type EventInfo = {
  id: string
  name: string
  city: string
  start: string
  date?: string
  url: string
  format: string
  type: string
  pool: string
  team?: boolean
  capacity?: number
  registered?: number
  swiss?: number
  cut?: number
  dayOne?: number
  threshold?: number
  listed?: boolean
}
export const featured: Record<string, EventInfo> = {
  [NA]: {
    id: NA,
    name: 'North American Regional Championships',
    city: 'Las Vegas, NV',
    start: '2026-12-11T19:00:00Z',
    date: 'Dec 11–13, 2026',
    url: official(NA),
    type: 'REGIONAL',
    format: 'CONSTRUCTED',
    pool: 'Radiance',
    swiss: 12,
    cut: 8,
    dayOne: 6,
    threshold: 12,
  },
  [EU]: {
    id: EU,
    name: 'European Regional Championship',
    city: 'Stuttgart, Germany',
    start: '2026-11-06T08:16:32Z',
    date: 'Nov 6–8, 2026',
    url: 'https://locator.riftbound.uvsgames.com/events/1227032',
    type: 'REGIONAL',
    format: 'CONSTRUCTED',
    pool: 'Radiance',
    swiss: 12,
    cut: 8,
    dayOne: 6,
    threshold: 12,
  },
  [CN]: {
    id: CN,
    name: 'China Regional Championship',
    city: 'Guangzhou, China',
    start: '2027-01-02',
    date: 'Jan 2–3, 2027',
    url: banSource,
    type: 'REGIONAL',
    format: 'CONSTRUCTED',
    pool: 'Radiance',
    cut: 8,
  },
  [WORLDS]: {
    id: WORLDS,
    name: 'World Showcase',
    city: 'Shanghai, China',
    start: '2027-01-22',
    date: 'Jan 22–23, 2027',
    url: worldsSource,
    type: 'WORLD_CHAMPIONSHIP',
    format: 'CONSTRUCTED',
    pool: 'Legacy',
    swiss: 9,
    cut: 4,
  },
}
export function eventInfo(e: Tournament) {
  return e.info ?? featured[NA]
}
export function cardPool(date: string, name: string) {
  const day = date.slice(0, 10)
  if (day >= '2027-01-29' || (/\bLegacy\b/i.test(name) && day >= '2027-01-15'))
    return day < '2027-04-30' ? 'Legacy' : 'Unknown'
  if (day >= '2026-10-23') return 'Radiance'
  if (day >= '2026-07-31') return 'Vendetta'
  if (day >= '2026-05-08') return 'Unleashed'
  if (day >= '2026-02-13') return 'Spiritforged'
  return 'Unknown'
}
export const formatLabel = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (x) => x.toUpperCase())
export const displayDate = (info: EventInfo, zone = 'UTC') =>
  info.date ??
  new Date(info.start).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone,
    timeZoneName: 'short',
  })
export function stageLabel(e: Tournament, n: number) {
  const info = eventInfo(e)
  const r = e.rounds.find((r) => r.number === n)
  if (r?.stage === 3) {
    const left = (info.cut ?? 0) / 2 ** (n - (info.swiss ?? 0) - 1)
    return left === 8
      ? 'Quarterfinals'
      : left === 4
        ? 'Semifinals'
        : left === 2
          ? 'Final'
          : left > 8
            ? 'Top ' + left
            : 'Playoffs'
  }
  return info.dayOne ? (n > info.dayOne ? 'Day 2 Swiss' : 'Day 1 Swiss') : 'Swiss'
}

// Store names remain useful when several shops run the same event. Drop a
// trailing local clock and an exact repeat of the city from display labels.
export function compactName({ name, city }: Pick<EventInfo, 'name' | 'city'>) {
  const label = name
    .replace(/\s+(?:[-–—|·@]\s*)?(?:[01]?\d|2[0-3]):[0-5]\d\s*(?:Uhr|[ap]\.?m\.?)?$/i, '')
    .trim()
  const parts = label.split(/\s+[-–—|·]\s+/)
  if (parts.length > 2 && parts.at(-1)?.toLowerCase() === city.split(',')[0].trim().toLowerCase())
    parts.pop()
  return parts.join(' · ') || name
}
