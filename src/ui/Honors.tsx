import { Award } from 'lucide-react'
import { tiers } from '../players'
import './honors.css'

export function Honors({
  tier,
  bestOf,
  events,
}: {
  tier: number
  bestOf?: boolean
  events?: string[]
}) {
  return (
    <span className="honors">
      {bestOf && (
        <span
          className="winnerTag"
          title={events?.length ? 'Best-Of · ' + events.join(' / ') : 'Best-Of'}
        >
          <Award size={12} />
          <span>Best-Of</span>
        </span>
      )}
      <span className="leaderTier" data-tier={tier}>
        {tiers[tier]}
      </span>
    </span>
  )
}
