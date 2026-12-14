import { Drawer } from '@base-ui/react/drawer'
import { BottomSheet } from './BottomSheet'
import { useClock } from './useClock'
import { localDate } from '../time'
import { AppLink } from './AppLink'
import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronRight, Trophy } from 'lucide-react'
import type { Career } from '../career'
import { InfoTip } from './InfoTip'
import { Header, Footer } from './Header'
import { legendArt, legendName, Portrait } from '../legends'
import { record, normalizeSearch } from '../presentation'
import { formatLabel } from '../events'
import { pathFor } from '../paths'
import { useStars } from './useStars'
import { Honors } from './Honors'
import { level } from '../players'
import { SearchBox, StarButton } from './shared'
import { watchUpdates } from '../updates'
import './career.css'

export function CareerPage({
  data,
  go,
}: {
  data: Career
  go: (tour: 'events' | 'worlds') => void
}) {
  const { zone } = useClock()
  const { player: p, entries, byLegend } = data
  const stars = useStars()
  const [search, setSearch] = useState('')
  useEffect(() => (import.meta.env.PROD ? watchUpdates() : undefined), [])
  const visible = entries.filter(({ info, player }) =>
    normalizeSearch(
      [info.name, info.city, info.pool, info.format, legendName(player.legend)].join(' '),
    ).includes(normalizeSearch(search)),
  )
  return (
    <>
      <Header go={go} current="players" />
      <main className="wrap career">
        <AppLink className="careerBack" href="/players">
          <ChevronRight size={15} />
          All players
        </AppLink>
        <div className="careerIntro">
          <img
            className="careerArt"
            src={byLegend.length ? legendArt(byLegend[0].code) : '/art/banner.webp'}
            alt=""
          />
          <div className="careerName">
            <Portrait player={{ legend: byLegend[0]?.code ?? p.legend }} size={70} />
            <div>
              <h1>{p.name}</h1>
              {p.tag && <span>#{p.tag}</span>}
            </div>
          </div>
          <StarButton p={p} v={stars} showLabel />
          <dl>
            {[
              ['Tournaments', data.events],
              ['Matches', data.total],
              ['Record', record(data)],
              ['Win rate', data.rate],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="careerBody">
          <section>
            <div className="careerHead">
              <h2>
                Tournament history
                <InfoTip label="About tournament history">
                  UVS links marked “Inferred” use a unique handle and qualifying finish. Legend
                  ranks use all completed Constructed events. Records exclude byes and pending
                  matches.
                </InfoTip>
              </h2>
              <SearchBox label="Search tournaments or Legends" value={search} set={setSearch} />
            </div>
            <div className="sheet careerList">
              {visible.map((e) => {
                const t = e.info
                const name = e.player.legend ? legendName(e.player.legend) : formatLabel(t.format)
                const external = t.id.startsWith('uvs-')
                const byes = e.matches.filter((m) => m.outcome === 'Bye').length
                return (
                  <article key={t.id}>
                    <AppLink
                      href={external ? t.url : pathFor({ event: t.id, player: e.player.id })}
                      className="careerEvent"
                    >
                      <Portrait player={e.player} size={44} />
                      <div>
                        <strong>{t.name}</strong>
                        <small>
                          {localDate(t.start, zone, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}{' '}
                          · {name}
                          {!external && t.city && ' · ' + t.city}
                          {e.inferred && ' · Inferred'}
                        </small>
                        {level(t) > 0 && <Honors tier={level(t)} bestOf={e.bestOf} />}
                      </div>
                      <div className="careerFinish">
                        <b title={e.placement === 'DQ' ? 'Disqualified' : undefined}>
                          {e.placement === 'Champion' && <Trophy size={14} />}
                          {e.placement ??
                            (e.status === 'UNSTARTED' ? 'Registered' : formatLabel(e.status))}
                        </b>
                        <small>{e.total ? record(e) + ' · ' + e.rate : 'No results yet'}</small>
                        {byes > 0 && (
                          <small>
                            +{byes} {byes === 1 ? 'bye' : 'byes'}
                          </small>
                        )}
                      </div>
                      <ChevronRight size={17} />
                    </AppLink>
                    {!!e.matches.length && <CareerRounds entry={e} />}
                  </article>
                )
              })}
              {!visible.length && (
                <p className="empty">
                  No matching tournaments.{' '}
                  <button className="raceLink" onClick={() => setSearch('')}>
                    Clear search
                  </button>
                </p>
              )}
            </div>
          </section>
          <aside>
            <h2>Legend record</h2>
            <div className="sheet careerLegends">
              {byLegend.map((row) => (
                <AppLink key={row.code} href={'/stats?legend=' + row.code}>
                  <Portrait player={{ legend: row.code }} size={36} />
                  <span>
                    <strong>{legendName(row.code)}</strong>
                    <small>
                      {record(row)} · {row.events} {row.events === 1 ? 'event' : 'events'}
                    </small>
                  </span>
                  {row.rank && (
                    <span className="legendPosition" title="All-time Legend rank">
                      #{row.rank}
                    </span>
                  )}
                  <b>{row.rate}</b>
                </AppLink>
              ))}
              {!byLegend.length && <p>No published Legends yet.</p>}
            </div>
            <AppLink className="raceLink" href="/events">
              Browse tournaments <ArrowUpRight size={15} />
            </AppLink>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  )
}

function CareerRounds({ entry: e }: { entry: Career['entries'][number] }) {
  const t = e.info
  const external = t.id.startsWith('uvs-')
  const matches = (detailed: boolean) =>
    e.matches.map((m) => {
      const label = [
        'Round ' + m.round,
        m.opponent && 'vs ' + m.opponent,
        m.outcome === 'W'
          ? 'Win'
          : m.outcome === 'L'
            ? 'Loss'
            : m.outcome === 'D'
              ? 'Draw'
              : m.outcome,
        m.opponent && m.outcome !== 'Pending' && m.score,
      ]
        .filter(Boolean)
        .join(' · ')
      return (
        <AppLink
          href={
            external
              ? t.url
              : pathFor({
                  event: t.id,
                  tab: 'Matches',
                  round: m.round,
                  match: m.id,
                })
          }
          key={m.id}
          data-result={m.outcome}
          title={label}
          aria-label={label}
        >
          {detailed && (
            <>
              <small>R{m.round}</small>
              <strong>{m.opponent ?? (m.outcome === 'Bye' ? 'Bye' : 'No opponent')}</strong>
              <span>{m.opponent && m.outcome !== 'Pending' ? m.score : '—'}</span>
            </>
          )}
          <b>{m.outcome === 'Pending' ? '…' : m.outcome}</b>
          {detailed && (external ? <ArrowUpRight size={15} /> : <ChevronRight size={15} />)}
        </AppLink>
      )
    })
  return (
    <>
      <div className="careerRounds">{matches(false)}</div>
      <Drawer.Root swipeDirection="down">
        <Drawer.Trigger className="roundSummary" aria-label={'View matches for ' + t.name}>
          <span>
            {e.matches.length} {e.matches.length === 1 ? 'match' : 'matches'}
          </span>
          <span aria-hidden="true">
            {e.matches.map((m) => (
              <i key={m.id} data-result={m.outcome} />
            ))}
          </span>
          <ChevronRight size={16} />
        </Drawer.Trigger>
        <BottomSheet title={t.name}>
          <div className="roundDetails">{matches(true)}</div>
        </BottomSheet>
      </Drawer.Root>
    </>
  )
}
