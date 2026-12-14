import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronRight, Trophy } from 'lucide-react'
import type { Career } from '../career'
import { Header, Footer } from './Header'
import { legendArt, legendName, Portrait } from '../legends'
import { record, normalizeSearch } from '../presentation'
import { formatLabel } from '../events'
import { pathFor } from '../paths'
import { SearchBox } from './shared'
import { watchUpdates } from '../updates'
import './career.css'

export function CareerPage({
  data,
  go,
}: {
  data: Career
  go: (tour: 'events' | 'worlds') => void
}) {
  const { player: p, entries, byLegend } = data
  const [search, setSearch] = useState('')
  useEffect(() => (import.meta.env.PROD ? watchUpdates() : undefined), [])
  const visible = entries.filter(({ info, player }) =>
    normalizeSearch(
      [info.name, info.city, info.pool, info.format, legendName(player.legend)].join(' '),
    ).includes(normalizeSearch(search)),
  )
  return (
    <>
      <Header go={go} />
      <main className="wrap career">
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
              <span>{p.tag ? '#' + p.tag + ' · ' : ''}Player profile</span>
            </div>
          </div>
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
              <h2>Tournament history</h2>
              <SearchBox label="Search tournaments or Legends" value={search} set={setSearch} />
            </div>
            <div className="sheet careerList">
              {visible.map((e) => {
                const t = e.info
                const name = e.player.legend ? legendName(e.player.legend) : formatLabel(t.format)
                return (
                  <article key={t.id}>
                    <a href={pathFor({ event: t.id, player: p.id })} className="careerEvent">
                      <Portrait player={e.player} size={44} />
                      <div>
                        <strong>{t.name}</strong>
                        <small>
                          {new Date(t.start).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            timeZone: 'UTC',
                          })}{' '}
                          · {name}
                          {t.city && ' · ' + t.city}
                        </small>
                      </div>
                      <div className="careerFinish">
                        <b>
                          {e.placement === 'Champion' && <Trophy size={14} />}
                          {e.placement ??
                            (e.status === 'UNSTARTED' ? 'Registered' : formatLabel(e.status))}
                        </b>
                        <small>{e.total ? record(e) + ' · ' + e.rate : 'No results yet'}</small>
                      </div>
                      <ChevronRight size={17} />
                    </a>
                    {!!e.matches.length && (
                      <div className="careerRounds">
                        {e.matches.map((m) => {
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
                            <a
                              href={pathFor({
                                event: t.id,
                                tab: 'Matches',
                                round: m.round,
                                match: m.id,
                              })}
                              key={m.id}
                              data-result={m.outcome}
                              title={label}
                              aria-label={label}
                            >
                              {m.outcome === 'Pending' ? '…' : m.outcome}
                            </a>
                          )
                        })}
                      </div>
                    )}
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
                <div key={row.code}>
                  <Portrait player={{ legend: row.code }} size={36} />
                  <span>
                    <strong>{legendName(row.code)}</strong>
                    <small>
                      {record(row)} · {row.events} {row.events === 1 ? 'event' : 'events'}
                    </small>
                  </span>
                  <b>{row.rate}</b>
                </div>
              ))}
              {!byLegend.length && <p>No published Legends yet.</p>}
            </div>
            <p>
              Includes public results tracked by Riftline for this player ID across all sets. Byes
              and pending matches don’t count toward the record. Ranks show the latest Swiss
              standing unless a playoff finish is available.
            </p>
            <a className="raceLink" href="/events">
              Browse tournaments <ArrowUpRight size={15} />
            </a>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  )
}
