import { Filter } from './Filter'
import { useUpdateState } from '../updates'
import { useEffect } from 'react'
import { ArrowUpRight, CalendarPlus, Check, ChevronDown, ChevronRight, Radio } from 'lucide-react'
import { progress } from '../presentation'
import type { Tournament } from '../model'
import './schedule.css'

interface ScheduleProps {
  event: Tournament
  openRound: (round: number) => void
  openMatch: (id: string) => void
  openPlayer: (id: string) => void
}

// The Dec 9 update moved all elimination matches to Sunday.
// https://x.com/riftboundop/status/2130747598252196063
const days = [
  {
    name: 'Friday',
    title: 'Day 1 Swiss',
    rounds: [1, 2, 3, 4, 5, 6],
    advance: 'Players with at least 12 match points advance to Saturday.',
  },
  {
    name: 'Saturday',
    title: 'Day 2 Swiss',
    rounds: [7, 8, 9, 10, 11, 12],
    advance: 'The top eight after 12 rounds advance to Sunday.',
  },
  {
    name: 'Sunday',
    title: 'Top 8',
    rounds: [13, 14, 15],
    advance: 'Single elimination. All eight players earn a Worlds invitation.',
  },
]
const localZone = 'America/Los_Angeles'
const stream = 'https://www.twitch.tv/riftbound'
const knockout = ['Quarterfinals', 'Semifinals', 'Final']
const broadcast = (index: number) => `2026-12-${11 + index}T19:00:00Z`

// Reminders for known broadcast starts. Later round times depend on results.
function calendarFile() {
  const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QDev//Riftbound NA//EN',
    ...days.flatMap((day, index) => [
      'BEGIN:VEVENT',
      `UID:202612${11 + index}-broadcast@riftbound.qdev.gg`,
      `DTSTAMP:${now}`,
      `DTSTART:${broadcast(index).replace(/[-:]/g, '')}`,
      `SUMMARY:Riftbound NA Regional Championship - ${day.title} broadcast`,
      `URL:${stream}`,
      `DESCRIPTION:Watch the official broadcast on ${stream}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'riftbound-na-broadcasts.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function formatTime(iso: string, zone: string, day: number) {
  const date = new Date(iso)
  const opts = { timeZone: zone }
  const dayOfMonth = Number(date.toLocaleDateString('en-US', { ...opts, day: 'numeric' }))
  const time = date.toLocaleTimeString('en-US', { ...opts, hour: 'numeric', minute: '2-digit' })
  return (
    <time dateTime={iso}>
      {time}
      {dayOfMonth !== day && <small>Dec {dayOfMonth}</small>}
    </time>
  )
}

function upcomingInfo(number: number) {
  if (number === 13)
    return 'The top eight Swiss finishers play four quarterfinals. Two matches will be streamed.'
  if (number === 14)
    return 'All four quarterfinal winners play on stream. The winners meet in the final.'
  if (number === 15) return 'The two semifinal winners play for the North American title on stream.'
  if (number === 7)
    return 'Players return with their Day 1 records. Pairings will appear here once published.'
  if (number === 1) return 'The opening Swiss pairings will appear here once published.'
  return `Pairings depend on the results of round ${number - 1}. The exact start time is still open.`
}

export function Schedule({ event, openRound }: ScheduleProps) {
  const [selected, setSelected] = useUpdateState<number | null>('selected', null)
  const [expanded, setExpanded] = useUpdateState<number | null>('expanded', null)
  const [zone, setZone] = useUpdateState('zone', localZone)
  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || localZone), [])
  const latest = Math.max(1, ...event.rounds.map((r) => r.number))
  const day = selected ?? (latest > 12 ? 2 : latest > 6 ? 1 : 0)
  const current = days[day]!
  const zoneName = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
    .formatToParts(new Date(broadcast(day)))
    .find((part) => part.type === 'timeZoneName')?.value
  return (
    <section className="rb-schedule" aria-label="Tournament schedule">
      <div className="cal-head">
        <h2>Schedule</h2>
        <Filter
          className="cal-zone"
          label="Time zone"
          value={zone === localZone ? 'venue' : 'viewer'}
          onChange={(value) =>
            setZone(
              value === 'venue' ? localZone : Intl.DateTimeFormat().resolvedOptions().timeZone,
            )
          }
          options={[
            { value: 'venue', label: 'Las Vegas time', short: 'Las Vegas' },
            { value: 'viewer', label: 'Your local time', short: 'Your time' },
          ].map((o) =>
            o.value === (zone === localZone ? 'venue' : 'viewer')
              ? {
                  ...o,
                  label: o.label + ' (' + zoneName + ')',
                  short: o.short + ' (' + zoneName + ')',
                }
              : o,
          )}
        />
      </div>
      <div className="cal-layout">
        <div role="group" aria-label="Competition day in Las Vegas" className="cal-days">
          {days.map(({ name, title, rounds }, index) => {
            const hasLive = event.rounds.some(
              (r) => rounds.includes(r.number) && r.status === 'IN_PROGRESS',
            )
            return (
              <button
                key={name}
                type="button"
                aria-pressed={day === index}
                onClick={() => {
                  setSelected(index)
                  setExpanded(null)
                }}
              >
                <span className="cal-date">
                  <span>Dec</span>
                  {11 + index}
                </span>
                <span className="cal-day">
                  <strong>
                    {name.slice(0, 3)}
                    <span>{name.slice(3)}</span>
                    {hasLive && <i aria-label="In progress" />}
                  </strong>
                  <span>{title}</span>
                </span>
                <ChevronRight size={15} />
              </button>
            )
          })}
        </div>
        <section className="cal-agenda" aria-label={current.name}>
          <div className="cal-summary">
            <h3>{current.title}</h3>
            <p>{current.advance}</p>
          </div>
          <ol>
            {current.rounds.map((number) => {
              const round = event.rounds.find((r) => r.number === number)
              const matches = event.matches.filter((m) => m.round === number)
              const { reported, total, byes } = progress(matches)
              const live = round?.status === 'IN_PROGRESS'
              const final = round?.status === 'FINALIZED' || round?.status === 'COMPLETED'
              const ready = matches.length > 0
              const start =
                round?.startedAt ?? (number === 1 || number === 7 ? broadcast(day) : null)
              const state = final ? 'Final' : live ? 'Live' : ready ? 'Paired' : 'Upcoming'
              return (
                <li key={number} data-state={state}>
                  <button
                    type="button"
                    className="cal-round"
                    aria-expanded={ready ? undefined : expanded === number}
                    onClick={() =>
                      ready ? openRound(number) : setExpanded(expanded === number ? null : number)
                    }
                  >
                    <span className="cal-time">
                      {start ? formatTime(start, zone, day + 11) : 'TBD'}
                    </span>
                    <span className="cal-node">{final && <Check size={12} strokeWidth={3} />}</span>
                    <span className="cal-label">
                      <strong>{knockout[number - 13] ?? `Round ${number}`}</strong>
                      {!!total && (
                        <small>
                          {live
                            ? `${reported} of ${total} reported`
                            : `${total} ${total === 1 ? 'table' : 'tables'}`}
                          {byes > 0 && ' + bye'}
                        </small>
                      )}
                    </span>
                    <span className="cal-state">{state}</span>
                    {ready ? <ChevronRight size={17} /> : <ChevronDown size={16} />}
                  </button>
                  {!ready && expanded === number && (
                    <p className="cal-detail">{upcomingInfo(number)}</p>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
        <aside className="cal-stream">
          <h3>
            <Radio size={19} /> Broadcast
          </h3>
          <div className="cal-stream-time">
            {formatTime(broadcast(day), zone, day + 11)} {zoneName}
          </div>
          <div className="cal-links">
            <a href={stream} target="_blank" rel="noreferrer">
              Twitch <ArrowUpRight size={14} />
            </a>
            <a href="https://www.youtube.com/@riftbound" target="_blank" rel="noreferrer">
              YouTube <ArrowUpRight size={14} />
            </a>
          </div>
          <button type="button" onClick={calendarFile}>
            <CalendarPlus size={16} /> Add all 3 broadcasts to calendar
          </button>
        </aside>
      </div>
    </section>
  )
}
