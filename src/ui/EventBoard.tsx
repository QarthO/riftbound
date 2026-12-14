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
type BoardView = 'live' | 'today' | 'next'
export function boardGroups(queue: Listing[], zone: string, today: string) {
  const live: Listing[] = [],
    starts: Listing[] = [],
    later: Listing[] = []
  for (const item of queue) {
    if (item.state === 'live') live.push(item)
    else if (item.state === 'upcoming') {
      if (dayKey(item.start, zone) === today) starts.push(item)
      else later.push(item)
    }
  }
  // When the local day is over, preview the next two pages instead.
  const next = starts.length ? [] : later.slice(0, 6)
  return { live, today: starts, next, later: later.slice(next.length) }
}
export function EventBoard({ queue }: { queue: Listing[] }) {
  const { zone, today } = useClock()
  const [choice, choose] = useState<BoardView>()
  const [positions, turn] = useState({ live: 0, today: 0, next: 0 })
  const groups = boardGroups(queue, zone, today)
  const schedule = groups.today.length ? 'today' : 'next'
  const selected = choice && groups[choice].length ? choice : groups.live.length ? 'live' : schedule
  const active = selected === 'live'
  const rows = groups[selected]
  const pages = Math.max(1, Math.ceil(rows.length / 3))
  const index = Math.min(positions[selected], pages - 1)
  const setPage = (n: number) => {
    choose(selected)
    turn({ ...positions, [selected]: n })
  }
  const visible = rows.slice(index * 3, index * 3 + 3)
  const single = visible.length === 1

  return (
    <section
      aria-label="Tournament schedule"
      className="sheet eventBoard"
      data-live={active}
      data-count={visible.length}
    >
      <div className="boardTitle">
        <div className="boardToggle" role="group" aria-label="Event status">
          <button
            aria-label={'Live now ' + groups.live.length}
            data-short="Live"
            aria-pressed={active}
            disabled={!groups.live.length}
            onClick={() => choose('live')}
          >
            <Radio size={17} />
            <span>Live now</span>
            <b>{groups.live.length}</b>
          </button>
          <button
            aria-label={
              (schedule === 'today' ? 'Starting today ' : 'Up next ') + groups[schedule].length
            }
            data-short={schedule === 'today' ? 'Today' : 'Next'}
            aria-pressed={!active}
            disabled={!groups[schedule].length}
            onClick={() => choose(schedule)}
          >
            <CalendarDays size={16} />
            <span>{schedule === 'today' ? 'Starting today' : 'Up next'}</span>
            <b>{groups[schedule].length}</b>
          </button>
        </div>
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
                {sameDay && !t.date ? clockTime(t.start, zone) : shortDate(t.start, zone)}
                {!sameDay && !t.date && <small>{clockTime(t.start, zone)}</small>}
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
