import { useState } from 'react'
import { ArrowRight, ChevronRight, Radio, CalendarDays, Trophy } from 'lucide-react'
import { level, tiers } from '../players'
import { pathFor } from '../paths'
import type { EventInfo } from '../events'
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
export function isToday(t: EventInfo, day: number) {
  return Math.floor(Date.parse(t.start) / 86400000) === day
}
const shortDate = (t: Listing) =>
  new Date(t.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export function EventBoard({ queue, day }: { queue: Listing[]; day: number }) {
  const [expanded, expand] = useState(false)
  const live = queue.filter((t) => t.state === 'live')
  const upcoming = queue.filter((t) => t.state === 'upcoming')
  const active = live.length > 0
  const rows = active ? live : upcoming
  const today = !active && rows[0] && isToday(rows[0], day)
  return (
    <section className="sheet eventBoard" data-live={active}>
      <div className="boardTitle">
        {active ? <Radio size={20} /> : <CalendarDays size={19} />}
        <h2>{active ? 'Live now' : today ? 'Starting today' : 'Up next'}</h2>
        {active ? <b>{live.length}</b> : <small>UTC</small>}
        {!active && <span className="quietBoard">No confirmed live events</span>}
      </div>
      {rows.slice(0, expanded ? undefined : 4).map((t) => {
        const sameDay = isToday(t, day)
        return (
          <a key={t.id} href={pathFor({ event: t.id, tab: active ? 'Matches' : undefined })}>
            {active ? (
              <b className="roundMark">{t.round ? 'R' + t.round : 'Live'}</b>
            ) : (
              <time dateTime={t.start} data-today={sameDay}>
                {sameDay ? 'Today' : shortDate(t)}
                {!t.date && <small>{new Date(t.start).toISOString().slice(11, 16)}</small>}
              </time>
            )}
            <span>
              <strong title={t.name}>{t.name}</strong>
              <small>
                <Tier item={t} />
                {[t.city, t.pool !== 'Unknown' && t.pool].filter(Boolean).join(' · ')}
              </small>
            </span>
            {t.progress ? (
              <span className="scoreMeter">
                <small>
                  {t.progress.reported} / {t.progress.total} reported
                </small>
                <progress
                  aria-label="Matches reported"
                  value={t.progress.reported}
                  max={t.progress.total}
                />
              </span>
            ) : (
              <small>{t.registered != null ? t.registered + ' players' : ''}</small>
            )}
            <ChevronRight size={15} />
          </a>
        )
      })}
      {!rows.length && <p className="empty">No scheduled tournaments</p>}
      {rows.length > 4 && (
        <button className="raceLink" onClick={() => expand(!expanded)}>
          {expanded ? 'Show less' : 'Show all ' + rows.length}
        </button>
      )}
    </section>
  )
}
export function Circuit({ items, spots, day }: { items: Listing[]; spots: number; day: number }) {
  return (
    <section className="sheet circuitPath">
      <div className="boardTitle">
        <Trophy size={18} />
        <h2>Championships</h2>
        <a href="/worlds">
          {spots}/24 qualified <ArrowRight size={14} />
        </a>
      </div>
      {items
        .slice()
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
        .map((t) => (
          <a
            key={t.id}
            data-state={t.state}
            href={pathFor({ event: t.id })}
            title={t.name + ' · ' + t.city}
          >
            <time dateTime={t.start}>{shortDate(t)}</time>
            <i aria-hidden="true" />
            <span>
              <strong>{t.name}</strong>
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
                    : isToday(t, day)
                      ? 'Today'
                      : 'Upcoming'}
            </b>
            <ChevronRight size={14} />
          </a>
        ))}
    </section>
  )
}
