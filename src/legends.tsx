import { lookupLegend } from './legend-data'
import type { Player } from './model'

export function legendName(code: string | null) {
  return lookupLegend(code)?.champion ?? code ?? 'Unknown legend'
}

export function legendTitle(code: string | null) {
  const legend = lookupLegend(code)
  return legend ? `${legend.champion}, ${legend.title}` : legendName(code)
}

export function legendArt(code: string | null) {
  return `/art/${lookupLegend(code)?.code ?? 'unknown'}.webp`
}

type PortraitProps = {
  player: Pick<Player, 'legend'>
  size?: number
  className?: string
}

export function Portrait({ player, size = 36, className }: PortraitProps) {
  const title = legendTitle(player.legend)
  return (
    <img
      className={className}
      src={legendArt(player.legend)}
      alt={title}
      title={title}
      width={size}
      height={size}
      decoding="async"
      style={{
        display: 'block',
        borderRadius: '50%',
        flexShrink: 0,
        objectFit: 'cover',
        backgroundColor: '#303239',
      }}
    />
  )
}
