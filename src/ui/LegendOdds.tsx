import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Match } from '../model'
import { legendName } from '../legends'
import { legendCode, rateLabel, type estimate } from '../legend-stats'
import type { View } from '../presentation'
import './legends.css'

export function OddsBar({ odds, label }: { odds: ReturnType<typeof estimate>; label: string }) {
  if (!odds) return <p className="noOdds">More results needed for an estimate</p>
  return (
    <div className="legendOdds">
      <div>
        <b>{odds.left}%</b>
        <span>{label}</span>
        <b>{odds.right}%</b>
      </div>
      <div className="oddsTrack">
        <i style={{ width: odds.left + '%' }} />
      </div>
      <small>
        {odds.mirror
          ? 'Same legend on both sides'
          : odds.meetings
            ? odds.meetings +
              ' decisive meeting' +
              (odds.meetings === 1 ? '' : 's') +
              (odds.meetings < 5 ? ' · Small sample' : '')
            : 'No decisive meetings · Field results only'}
      </small>
    </div>
  )
}

export function OddsNote() {
  return (
    <details className="oddsNote">
      <summary>How are odds estimated?</summary>
      <p>
        These are rough chances if there’s a winner. The selected events supply Legend results.
        Player skill, rank and the current score play no part.
      </p>
      <p>
        Each legend starts with five wins and five losses against the rest of the field. We compare
        their win odds, then weight that estimate like ten matches alongside their actual
        head-to-head wins. Draws, double losses, byes and mirrors are excluded. Mirrors are always
        even.
      </p>
    </details>
  )
}

export function MatchOdds({ v, m }: { v: View; m: Match }) {
  const [explaining, explain] = useState(false)
  const a = legendCode(v.players.get(m.a)?.legend ?? null)
  const b = legendCode(v.players.get(m.b ?? '')?.legend ?? null)
  if (!a || !b) return null
  const book = v.legends(m.round)
  const left = book.byCode.get(a),
    right = book.byCode.get(b)
  const h = left?.opponents.get(b)
  const odds = v.matchOdds(m)
  if (!odds && m.result) return null
  return (
    <section className="matchOdds">
      {explaining ? (
        <p className="oddsGuide">
          Only earlier rounds and selected events completed before this tournament count. Each
          legend starts with five wins and five losses against the rest of the field. That
          comparison counts as ten matches alongside direct wins. We skip draws, double losses and
          byes. Mirrors are even.
        </p>
      ) : (
        <>
          <div className="oddsNames">
            <strong>
              {legendName(a)} <small>{rateLabel(left)} WR</small>
            </strong>
            <strong>
              <small>{rateLabel(right)} WR</small> {legendName(b)}
            </strong>
          </div>
          <OddsBar odds={odds} label="Pre-match legend odds" />
          {odds && !odds.mirror && (
            <p>
              Before R{m.round}
              {v.previous.length
                ? ' · ' + v.previous.length + ' prior event' + (v.previous.length > 1 ? 's' : '')
                : ''}
              {h && (
                <>
                  {' '}
                  · H2H wins {h.wins}–{h.losses - h.doubleLosses}
                </>
              )}
            </p>
          )}
        </>
      )}
      <div className="oddsLinks">
        {odds && (
          <button aria-expanded={explaining} onClick={() => explain(!explaining)}>
            {explaining ? 'Back to odds' : 'How it works'}
          </button>
        )}
        {a === b ? (
          <button onClick={() => v.navigate('Legends')}>
            Legend rankings <ArrowRight size={14} />
          </button>
        ) : (
          <button onClick={() => v.compare(a, b)}>
            Compare legends <ArrowRight size={14} />
          </button>
        )}
      </div>
    </section>
  )
}
