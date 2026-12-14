import { AppLink } from './AppLink'
import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Radio, CalendarDays, Trophy } from 'lucide-react'
import { level, tiers } from '../players'
import { pathFor } from '../paths'
import { compactName, formatLabel } from '../events'
import { clockTime, dayKey, shortDate } from '../time'
import { useClock } from './useClock'
import type { Listing } from '../overview'
import './honors.css'
import './event-board.css'

export function Tier({ item }: { item: Parameters<typeof level>[0] }) {
  const tier = level(item)
  return tier ? (
    <span className="leaderTier" data-tier={tier}>
      {tiers[tier]}
    </span>
  ) : null
}
export function EventBoard({ queue }: { queue: Listing[] }) {
  const { zone, today } = useClock()
  const [page, setPage] = useState(0)
  const live = queue.filter((t) => t.state === 'live')
  const upcoming = queue.filter((t) => t.state === 'upcoming')
  const active = live.length > 0
  const rows = active ? live : upcoming
  const pages = Math.max(1, Math.ceil(rows.length / 3))
  const index = Math.min(page, pages - 1)
  const visible = rows.slice(index * 3, index * 3 + 3)
  const startsToday = !active && visible[0] && dayKey(visible[0].start, zone) === today
  const single = visible.length === 1

  return (
    <section className="sheet eventBoard" data-live={active} data-count={visible.length}>
      <div className="boardTitle">
        {active ? <Radio size={20} /> : <CalendarDays size={19} />}
        <h2>{active ? 'Live now' : startsToday ? 'Starting today' : 'Up next'}</h2>
        {active && <b>{live.length}</b>}
        {pages > 1 && (
          <div className="boardPager">
            <button
              aria-label="Previous events"
              onClick={() => setPage((index + pages - 1) % pages)}
            >
              <ChevronLeft size={16} />
            </button>
            <span aria-live="polite">
              {index + 1} / {pages}
            </span>
            <button aria-label="Next events" onClick={() => setPage((index + 1) % pages)}>
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      {visible.map((t) => {
        const sameDay = dayKey(t.start, zone) === today
        return (
          <AppLink key={t.id} href={pathFor({ event: t.id, tab: active ? 'Matches' : undefined })}>
            {active ? (
              <b className="roundMark">{t.round ? 'R' + t.round : 'Live'}</b>
            ) : (
              <time dateTime={t.start} data-today={sameDay}>
                {sameDay ? 'Today' : shortDate(t.start, zone)}
                {!t.date && <small>{clockTime(t.start, zone)}</small>}
              </time>
            )}
            <span className="boardName">
              <strong title={t.name}>{compactName(t)}</strong>
              <small>
                <Tier item={t} />
                {[t.city, t.pool !== 'Unknown' && t.pool].filter(Boolean).join(' · ')}
              </small>
            </span>
            {t.progress ? (
              <span className="scoreMeter">
                <small>
                  {single && t.registered != null && <span>{t.registered} players</span>}
                  {t.progress.reported} / {t.progress.total} reported
                </small>
                <progress
                  aria-label="Matches reported"
                  value={t.progress.reported}
                  max={t.progress.total}
                />
              </span>
            ) : (
              <small>
                {[
                  single && formatLabel(t.format),
                  t.registered != null && t.registered + ' players',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
            <ChevronRight size={15} />
          </AppLink>
        )
      })}
      {!rows.length && <p className="empty">No scheduled tournaments</p>}
    </section>
  )
}
export function Circuit({ items, spots }: { items: Listing[]; spots: number }) {
  const { zone, today } = useClock()
  return (
    <section className="sheet circuitPath">
      <div className="boardTitle">
        <Trophy size={18} />
        <h2>Championships</h2>
        <AppLink href="/worlds">
          {spots}/24 qualified <ArrowRight size={14} />
        </AppLink>
      </div>
      {items
        .slice()
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
        .map((t) => (
          <AppLink
            key={t.id}
            data-state={t.state}
            href={pathFor({ event: t.id })}
            title={t.name + ' · ' + t.city}
          >
            <time dateTime={t.start}>{shortDate(t.start, zone)}</time>
            <i aria-hidden="true" />
            <span>
              <strong>{compactName(t)}</strong>
              <small>
                <Tier item={t} />
                {t.city}
              </small>
            </span>
            <b>
              {t.state === 'live'
                ? 'Live'
                : t.state === 'final'
                  ? (t.winner?.name ?? 'Final')
                  : t.state === 'scheduled'
                    ? 'Pending'
                    : dayKey(t.start, zone) === today
                      ? 'Today'
                      : 'Upcoming'}
            </b>
            <ChevronRight size={14} />
          </AppLink>
        ))}
    </section>
  )
}
