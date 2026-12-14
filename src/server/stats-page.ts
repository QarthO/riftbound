import { packStats, type StatsFeed } from '../stats'
import { readStats } from './store'
import { timed } from './timing'
const packed = new WeakMap<StatsFeed, ReturnType<typeof packStats>>()
export async function readStatsPage() {
  const feed = await timed('stats.history', readStats)
  const existing = packed.get(feed)
  if (existing) return existing
  return timed('stats.pack', () => {
    const result = packStats(feed)
    packed.set(feed, result)
    return result
  })
}
