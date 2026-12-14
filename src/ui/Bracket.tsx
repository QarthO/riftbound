import { eventInfo, NA, EU } from '../events'
import { useUpdateState } from '../updates'
import { ChevronRight, Trophy } from 'lucide-react'
import { Portrait, legendName } from '../legends'
import type { Match, Tournament } from '../model'
import './bracket.css'

type BracketProps = {
  event: Tournament
  openRound: (round: number) => void
  openMatch: (id: string) => void
  openPlayer: (id: string) => void
}

// Riot numbers the single-elimination section separately, from r1_m1 to r3_m1.
const seeds = [1, 8, 4, 5, 2, 7, 3, 6]
const stages = ['Quarterfinals', 'Semifinals', 'Final']
const label = (stage: number, index: number) =>
  stage === 2 ? 'Final' : `${stage ? 'SF' : 'QF'} ${index + 1}`

function winner(match?: Match) {
  if (match?.result === 'a' || match?.result === 'bye') return match.a
  if (match?.result === 'b') return match.b
  return null
}

export function Bracket({ event, openRound, openMatch, openPlayer }: BracketProps) {
  const [selection, setSelection] = useUpdateState<number | null>('selection', null)
  const [previewChoice, setPreviewChoice] = useUpdateState<boolean | null>('previewChoice', null)
  const info = eventInfo(event)
  const count = info.swiss ?? 12
  const swiss = event.rounds.findLast((r) => r.stage !== 3 && r.standings.length > 0)
  const swissFinal =
    swiss?.number === count && (swiss.status === 'FINALIZED' || swiss.status === 'COMPLETED')
  const showLeaders = previewChoice ?? swissFinal
  const players = new Map(event.players.map((p) => [p.id, p]))
  const seedFor = new Map(swiss?.standings.map((s) => [s.playerId, s.rank]))
  const draw = stages.map((_, stage) => {
    const matches = event.matches.filter((m) => m.round === stage + count + 1)
    return Array.from(
      { length: 4 >> stage },
      (_, index) =>
        matches.find((m) => m.slot === `r${stage + 1}_m${index + 1}`) ??
        matches.find((m) => !m.slot && m.table === index + 1),
    )
  })
  const published = draw[0]!.some(Boolean)
  const active =
    selection ??
    Math.max(
      0,
      draw.findLastIndex((column) => column.some(Boolean)),
    )
  const championId = winner(draw[2]![0])
  const champion = championId && players.get(championId)

  function renderPair(match: Match | undefined, stage: number, index: number) {
    const round = event.rounds.find((r) => r.number === count + 1 + stage)
    const live = round?.status === 'IN_PROGRESS' && match && !match.result
    const status =
      match?.result === 'double-loss'
        ? 'Double loss'
        : match?.result
          ? 'Final'
          : live
            ? 'Live'
            : 'Paired'
    const name = label(stage, index)
    const sides = (['a', 'b'] as const).map((side, position) => {
      const feeder = index * 2 + position
      const seed = seeds[feeder]!
      const source = draw[stage - 1]?.[feeder]
      const projected =
        !published && showLeaders && !stage ? swiss?.standings.find((s) => s.rank === seed) : null
      const id = match ? match[side] : (winner(source) ?? projected?.playerId)
      const player = id && players.get(id)
      const winning = match && winner(match) === id
      const emptyName =
        match && side === 'b' && !match.b
          ? 'Bye'
          : stage === 0
            ? `Seed ${seed}`
            : `Winner of ${label(stage - 1, feeder)}`
      if (!player) {
        return (
          <div key={side} className="cut-empty">
            {emptyName}
          </div>
        )
      }
      const rank = seedFor.get(player.id)
      return (
        <div key={side} className="cut-side" data-won={winning}>
          <button
            type="button"
            className="cut-player"
            onClick={() => openPlayer(player.id)}
            title={player.name}
          >
            {rank != null && <span className="cut-rank">#{rank}</span>}
            <Portrait player={player} size={32} />
            <span className="cut-identity">
              <strong>{player.name}</strong>
              <span>{legendName(player.legend)}</span>
            </span>
          </button>
          {match && (
            <span className="cut-score">
              {match.games.length || match.result
                ? side === 'a'
                  ? match.scoreA
                  : match.scoreB
                : '–'}
            </span>
          )}
          {projected && (
            <span className="cut-record">
              {projected.wins}–{projected.losses}–{projected.draws}
            </span>
          )}
        </div>
      )
    })
    return (
      <div className="cut-cell" key={name}>
        <div className="cut-pair" data-live={live}>
          {stage === 2 && (
            <div className="cut-cup" aria-hidden="true">
              <Trophy size={36} strokeWidth={1.5} />
            </div>
          )}
          {match ? (
            <button
              type="button"
              className="cut-match"
              onClick={() => openMatch(match.id)}
              aria-label={`Open ${name}, ${players.get(match.a)?.name} vs ${match.b ? players.get(match.b)?.name : 'bye'}`}
            >
              <span>
                {name}
                {match.table != null && ` · Table ${match.table}`}
              </span>
              <span>
                {status}
                <ChevronRight size={14} />
              </span>
            </button>
          ) : (
            <div className="cut-name">{name}</div>
          )}
          {sides}
          {stage === 2 && champion && (
            <button type="button" className="cut-champion" onClick={() => openPlayer(champion.id)}>
              <span>
                {info.id === NA ? 'NA champion' : info.id === EU ? 'EU champion' : 'Champion'}
              </span>
              <strong>{champion.name}</strong>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <section className="rb-cut" aria-label="Elimination bracket">
      <div className="cut-header">
        <h2>Top 8 bracket</h2>
        <span>{info.id === NA ? 'Sunday, Dec 13' : info.city}</span>
      </div>
      {!published && swiss ? (
        <div className="cut-preview">
          <p>
            {showLeaders ? (
              <>
                <strong>Seed preview</strong> based on round {swiss.number} standings.{' '}
              </>
            ) : null}
            {swissFinal
              ? 'Awaiting official pairings.'
              : 'Official pairings follow round ' + count + '.'}
          </p>
          <label>
            <input
              type="checkbox"
              checked={showLeaders}
              onChange={(e) => setPreviewChoice(e.target.checked)}
            />
            Show current top 8
          </label>
        </div>
      ) : (
        <p>
          Single elimination.
          {[NA, EU].includes(info.id) ? ' All eight players qualify for Worlds.' : ''}
        </p>
      )}
      <div className="cut-stages" role="group" aria-label="Bracket round">
        {stages.map((stage, i) => (
          <button
            type="button"
            key={stage}
            aria-pressed={active === i}
            onClick={() => setSelection(i)}
          >
            {stage}
          </button>
        ))}
      </div>
      <div className="cut-tree">
        {draw.map((column, stage) => (
          <div className="cut-column" key={stage} data-selected={stage === active}>
            <h3>
              {column.some(Boolean) ? (
                <button type="button" onClick={() => openRound(count + 1 + stage)}>
                  {stages[stage]} <ChevronRight size={16} />
                </button>
              ) : (
                stages[stage]
              )}
            </h3>
            <div className="cut-slots">
              {column.map((match, index) => renderPair(match, stage, index))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
