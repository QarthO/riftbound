import type { Tally } from '../legend-stats'
import { record } from '../presentation'

function shortCount(n: number) {
  if (n < 10_000) return String(n)
  if (n >= 999_950) return Math.round(n / 100_000) / 10 + 'm'
  return Math.round(n / 100) / 10 + 'k'
}

function withExact(label: string, exact: string) {
  return label === exact ? label : <span title={exact}>{label}</span>
}

export function countLabel(n: number) {
  return withExact(shortCount(n), String(n))
}

export function recordLabel(t?: Tally) {
  if (!t) return '—'
  return withExact([t.wins, t.losses, t.draws].map(shortCount).join('–'), record(t))
}
