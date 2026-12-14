import { Drawer } from '@base-ui/react/drawer'
import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { BottomSheet } from './BottomSheet'
import { useClock } from './useClock'
import { dayKey } from '../time'
import { AppLink } from './AppLink'
import { SetLabel } from './SetLabel'
import { statsUrl } from '../stats'
import { pathFor } from '../paths'
import { useState } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { legendStats, estimate, rateLabel, winRate } from '../legend-stats'
import { legendName } from '../legends'
import { record, type LocationState, type View } from '../presentation'
import { displayDate, banSource } from '../events'

export function Scope({
  v,
  where,
  change,
}: {
  v: View
  where: LocationState
  change: (next: LocationState) => void
}) {
  const { zone } = useClock()
  const [open, expand] = useState(false)
  const ids = v.included.map((s) => s.info.id)
  const count = v.included.filter(
    (s) => s.matches.length && [...s.players.values()].some((p) => p.legend),
  ).length
  const set = (scope?: string) => change({ ...where, scope, share: undefined })
  const mobile = useMediaQuery('(max-width: 700px)', {})
  const summary = (
    <>
      {' '}
      <SlidersHorizontal size={16} /> Stats{' '}
      <strong>
        {!where.scope ? (
          <>
            <SetLabel name={v.info.pool} /> · {count} {count === 1 ? 'event' : 'events'}
          </>
        ) : where.scope === 'event' ? (
          'This event'
        ) : (
          ids.length + ' selected'
        )}
      </strong>
      <ChevronDown size={15} />
    </>
  )
  const presets = (
    <div>
      <button aria-pressed={!where.scope} onClick={() => set()}>
        Same set
      </button>
      <button aria-pressed={where.scope === 'event'} onClick={() => set('event')}>
        This event
      </button>
    </div>
  )
  const options = open && (
    <div className="scopeOptions">
      {v.series.map(({ info, matches, players }) => {
        const selected = ids.includes(info.id)
        const known = matches.filter(
          (m) => m.result && m.b && players.get(m.a)?.legend && players.get(m.b)?.legend,
        ).length
        return (
          <label key={info.id}>
            <input
              type="checkbox"
              checked={selected}
              disabled={selected && ids.length === 1}
              onChange={() => {
                const next = selected ? ids.filter((id) => id !== info.id) : [...ids, info.id]
                set(
                  next.length === v.series.length
                    ? undefined
                    : next.length === 1 && next[0] === v.info.id
                      ? 'event'
                      : next.join(','),
                )
              }}
            />
            <span>
              {info.name}
              <small>{displayDate(info, zone)}</small>
            </span>
            <small>{known ? known + ' matchups' : 'No matchups'}</small>
          </label>
        )
      })}
      <p>
        <AppLink href="/events">Find events</AppLink> ·{' '}
        <a href={banSource} target="_blank" rel="noreferrer">
          Ban lists
        </a>
      </p>
    </div>
  )
  if (mobile)
    return (
      <section className="statScope">
        <Drawer.Root swipeDirection="down" open={open} onOpenChange={expand}>
          <Drawer.Trigger>{summary}</Drawer.Trigger>
          <BottomSheet title="Stats scope" actions={<Drawer.Close>Done</Drawer.Close>}>
            <div className="statScope">
              <div>{presets}</div>
              {options}
            </div>
          </BottomSheet>
        </Drawer.Root>
      </section>
    )
  return (
    <section className="statScope">
      <div>
        <button aria-expanded={open} onClick={() => expand(!open)}>
          {summary}
        </button>
        {presets}
      </div>
      {options}
    </section>
  )
}

export function History({ v, left, right }: { v: View; left: string; right: string }) {
  const { zone } = useClock()
  return (
    <div className="trends">
      <h4 className="historyHeading">
        Event history{' '}
        <AppLink href={statsUrl({ legend: left, vs: right })}>All-time stats ↗</AppLink>
      </h4>
      <div className="trendKey">
        <b>{legendName(left)}</b>
        <span>Win rate</span>
        <b>{legendName(right)}</b>
      </div>
      {v.included
        .filter((s) => s.matches.length)
        .map(({ info, matches, players }) => {
          const book = legendStats({ ...v.event, matches }, players)
          const a = book.byCode.get(left),
            b = book.byCode.get(right)
          const h = a?.opponents.get(right)
          const odds = estimate(book, left, right)
          return (
            <AppLink
              key={info.id}
              href={pathFor({
                event: info.id,
                tab: 'Legends',
                scope: 'event',
                legend: left,
                vs: right,
              })}
            >
              <strong>{info.name}</strong>
              <span className="trendBars">
                {rateLabel(a)}
                <i>
                  <em style={{ width: (winRate(a) ?? 0) * 100 + '%' }} />
                </i>
                <i>
                  <em style={{ width: (winRate(b) ?? 0) * 100 + '%' }} />
                </i>
                {rateLabel(b)}
              </span>
              <small>
                {dayKey(info.start, zone)} · H2H {h ? record(h) : '—'}
                {odds ? ' · Odds ' + odds.left + '% / ' + odds.right + '%' : ''}
              </small>
            </AppLink>
          )
        })}
    </div>
  )
}
