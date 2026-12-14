import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { EU, NA, type EventInfo } from '../events'
import { unpackSample, type Sample } from '../history'
import type { Tournament, Match, Player } from '../model'
import { playerEvent, type PlayerEvent } from '../players'
import { eventStats } from '../stats'

type Archive = Sample & { ranks: number[] }
const handle = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
function add(index: Map<string, Set<string>>, key: string, id: string) {
  const set = index.get(key) ?? new Set<string>()
  set.add(id)
  index.set(key, set)
}

// Only the closed 2026 championship field can acquire a provisional link.
// Build a fresh, reversible overlay. Never write guesses into source snapshots.
export function linkAccounts(archive: Archive[], eu: PlayerEvent, riot: PlayerEvent[]) {
  const names = new Map<string, Set<string>>(),
    riotNames = new Map<string, Set<string>>()
  const qualified = new Map<string, Set<string>>()
  const stuttgart = new Set(eu.rows.map((p) => p.id))
  for (const event of archive)
    event.players.forEach(([id, name], i) => {
      add(names, handle(name), id)
      if (event.ranks[i] > 0 && event.ranks[i] <= 64) add(qualified, id, event.info.id)
    })
  for (const p of eu.rows) add(names, handle(p.name), p.id)
  for (const e of riot) for (const p of e.rows) add(riotNames, handle(p.name), p.id)
  const candidates = new Map<string, Set<string>>()
  for (const [name, ids] of names)
    for (const id of ids)
      for (const riotId of riotNames.get(name) ?? []) add(candidates, id, riotId)
  const links = new Map<string, string>()
  const audit = { missing: 0, ambiguous: 0, unverified: 0, linked: 0 }
  for (const p of riot.find((e) => e.info.id === NA)?.rows ?? []) {
    const name = handle(p.name),
      ids = names.get(name)
    if (!ids) {
      audit.missing++
      continue
    }
    const id = ids.values().next().value!
    if (
      ids.size !== 1 ||
      name.length < 3 ||
      candidates.get(id)?.size !== 1 ||
      id.startsWith('guest-')
    ) {
      audit.ambiguous++
      continue
    }
    if ((qualified.get(id)?.size ?? 0) < (stuttgart.has(id) ? 2 : 1)) {
      audit.unverified++
      continue
    }
    links.set(id, p.id)
    audit.linked++
  }
  return { links, audit }
}

// A native event may start the day before Swiss. Require both geography and
// competition identity so a side event in the same venue cannot retire an RQ.
export function sameCompetition(
  old: Pick<EventInfo, 'id' | 'city' | 'start'>,
  t: PlayerEvent['info'],
) {
  if (
    !['REGIONAL', 'REGIONAL_QUALIFIER', 'REGIONAL_CHAMPIONSHIP'].includes(t.type) ||
    !Number.isFinite(Date.parse(t.start))
  )
    return false
  if (Math.abs(Date.parse(t.start) - Date.parse(old.start)) > 2 * 86400000) return false
  const city = handle(old.city.split(',')[0])
  if (!handle(t.city ?? '').includes(city) && !handle(t.name).includes(city)) return false
  if (/side event|challenge|skirmish|rebound|celebration|pre[- ]regional/i.test(t.name))
    return false
  const kind =
    old.id === EU
      ? t.type === 'REGIONAL_CHAMPIONSHIP' || /regional championship/i.test(t.name)
      : t.type === 'REGIONAL_QUALIFIER' || /regional qualifier|\bRQ\b/i.test(t.name)
  return kind
}
export function replaces(old: Pick<EventInfo, 'id' | 'city' | 'start'>, native: PlayerEvent) {
  return (
    native.completed &&
    sameCompetition(old, native.info) &&
    native.rows.some((r) => r.wins + r.losses + r.draws > 0)
  )
}

function prepare(a: Archive) {
  const event = playerEvent(unpackSample(a))
  const stats = eventStats(a)
  const positions = new Map(a.players.map(([id], i) => [id, i]))
  // Reconstruct just one player's matches for a profile, including playoff results.
  function appearance(id: string): Tournament | undefined {
    const index = positions.get(id)
    if (index === undefined) return
    const { info, players, ranks } = a
    const matches: Match[] = []
    const people = new Map<string, Player>()
    function player(i: number) {
      const [id, name, legend] = players[i]
      people.set(id, { id, name, legend, status: 'COMPLETED', tag: '' })
      return id
    }
    for (const [round, x, y, result, key, scoreA, scoreB] of a.pairs) {
      if (x !== index && y !== index) continue
      if (y < 0 && result !== 'bye') continue
      matches.push({
        id: key,
        a: player(x),
        b: y < 0 ? null : player(y),
        round,
        result,
        scoreA,
        scoreB,
        table: null,
        games: [],
      })
    }
    if (!matches.length) return
    const rounds = [...new Set(matches.map((m) => m.round))].map((number) => ({
      number,
      stage: number > info.swiss! ? (3 as const) : (1 as const),
      status: 'FINALIZED',
      duration: 0,
      startedAt: null,
      standings: [],
    }))
    return {
      info,
      players: [...people.values()],
      matches,
      rounds,
      updatedAt: a.end,
      status: 'COMPLETED',
      archiveRank: ranks[index] || undefined,
    }
  }
  return { event, stats, appearance }
}
let source: Archive[] | undefined
let cached: ReturnType<typeof prepare>[] | undefined
export function legacyIndex(europe: PlayerEvent, riot: PlayerEvent[]) {
  const disabled = process.env.RIFTLINE_UVS_BRIDGE === 'off'
  const archive = (source ??= JSON.parse(
    gunzipSync(readFileSync('archive/qualifiers.gz')).toString(),
  ) as Archive[])
  const selected = archive.filter((e) => !riot.some((t) => replaces(e.info, t)))
  const active = new Set(selected.map((e) => e.info.id))
  const euNative = riot.find((t) => replaces({ ...europe.info, city: 'Stuttgart' }, t))?.info.id
  if (!euNative) active.add(EU)
  const { links, audit } = linkAccounts(archive, europe, riot)
  if (disabled || !active.size) links.clear()
  const reverse = new Map([...links].map(([a, b]) => [b, a]))
  const entries = (cached ??= archive.map(prepare)).filter((e) => active.has(e.event.info.id))
  const rosters = [europe, ...entries.map((e) => e.event)]
    .filter((e) => active.has(e.info.id))
    .map((e) => ({
      info: e.info,
      completed: true,
      rows: e.rows
        .filter((p) => p.paired)
        .map((p) => (links.has(p.id) ? { ...p, sourceId: p.id, id: links.get(p.id)! } : p)),
    }))
  return { active, links, reverse, entries, rosters, audit, euNative }
}
