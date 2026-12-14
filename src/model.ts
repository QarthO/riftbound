export type Player = {
  profileId?: string
  id: string
  name: string
  tag: string
  legend: string | null // card code e.g. rad-149
  status: string // ACTIVE, DROPPED etc
}
// A drop, absent standing or double loss is never evidence of a penalty.
export const disqualified = (p?: Player) => p?.status === 'DISQUALIFIED'

export type Standing = {
  playerId: string
  rank: number
  points: number
  wins: number
  losses: number
  draws: number
  omw: number
  gw: number
  ogw: number
}
export type GameResult = 'a' | 'b' | 'draw' | 'double-loss'
export type Match = {
  id: string
  round: number // consecutive across stages
  table: number | null
  a: string // player id
  b: string | null // null = bye
  scoreA: number
  scoreB: number
  games: GameResult[]
  result: GameResult | 'bye' | null
  slot?: string // structural ID for bracket
}
export type Round = {
  number: number
  stage: 1 | 2 | 3
  status: string // FINALIZED, READY, IN_PROGRESS etc
  startedAt: string | null
  duration: number // minutes
  standings: Standing[]
}
export type Venue = {
  label: string
  address: {
    streetAddress: string
    addressLocality: string
    addressRegion?: string
    postalCode?: string
    addressCountry: string
  }
  geo?: { latitude: number; longitude: number }
}
export type Tournament = {
  archiveRank?: number
  archiveAwards?: string[]
  info?: import('./events').EventInfo
  venue?: Venue
  updatedAt: string // Riot timestamp
  status: string
  players: Player[]
  matches: Match[]
  rounds: Round[] // published rounds only
}
export class ScoresUnavailable extends Error {
  constructor(readonly status: 404 | 503) {
    super(status === 404 ? 'Event not found' : 'Tournament scores temporarily unavailable')
  }
}

export type Snapshot = {
  samples?: import('./history').Sample[]
  qualifiers?: { event: string; player: Player }[]
  event: Tournament
  checkedAt: string // last successful upstream check ISO
  stale: boolean
}
