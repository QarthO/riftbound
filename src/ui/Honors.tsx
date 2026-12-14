import { Award } from 'lucide-react'
import { tiers } from '../players'
import './honors.css'

export function Honors({ tier, bestOf }: { tier: number; bestOf?: boolean }) {
  return (
    <span className="honors">
      <span className="leaderTier" data-tier={tier}>
        {tiers[tier]}
      </span>
      {bestOf && (
        <span className="winnerTag">
          <Award size={12} />
          Best-Of
        </span>
      )}
    </span>
  )
}
