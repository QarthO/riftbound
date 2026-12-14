import { domain } from '../site'
import { readOverview } from './overview'
import { overviewCard } from '../overview'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createCanvas, GlobalFonts, loadImage, type Image } from '@napi-rs/canvas'
import type { Career } from '../career'
import { statsSearch, statsCard } from '../stats'
import { withHistory, readCareer, readStats } from './store'
import { legendArt, legendName } from '../legends'
import { parseLocation, record } from '../presentation'
import { WORLDS } from '../events'
import { draftGroups } from '../draft'
import { draftPreview, preview, type Preview } from '../preview'

const root = existsSync('dist/client/art/banner.webp') ? 'dist/client' : 'public'
const path = (asset: string) => resolve(root, '.' + asset)
const banner = '/art/banner.webp'
const gold = '#ffd173',
  white = '#fafafa',
  muted = '#c1c7d3',
  green = '#74e6b9',
  ink = '#101319'
const cache = new Map<string, Promise<Buffer>>()
const art = new Map<string, Promise<Image>>()
function image(asset: string) {
  let promise = art.get(asset)
  if (!promise) {
    promise = loadImage(path(asset)).catch((e) => {
      art.delete(asset)
      throw e
    })
    art.set(asset, promise)
  }
  return promise
}
// Use the site's own typefaces on the slim Linux image, including glyphs from the event roster.
for (const subset of ['latin', 'latin-ext', 'vietnamese']) {
  GlobalFonts.registerFromPath(
    resolve(
      'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-' +
        subset +
        '-700-normal.woff',
    ),
    'Score' + subset,
  )
  GlobalFonts.registerFromPath(
    resolve('node_modules/@fontsource-variable/inter/files/inter-' + subset + '-wght-normal.woff2'),
    'Label' + subset,
  )
}
GlobalFonts.registerFromPath(path('/fonts/noto-sc-event.ttf'), 'Roster')
const display = 'Scorelatin, Scorelatin-ext, Scorevietnamese, Roster'
const body = 'Labellatin, Labellatin-ext, Labelvietnamese, Roster'
type CareerCard = {
  kind: 'career'
  stale: false
  name: string
  legend: string | null
  events: number
  record: string
  rate: string
  note: string
}
function profileCard(data: Career): CareerCard {
  const main = data.byLegend[0]
  return {
    kind: 'career',
    stale: false,
    name: data.player.name,
    legend: main?.code ?? null,
    events: data.events,
    record: record(data),
    rate: data.rate,
    note: main
      ? legendName(main.code) + ' · ' + record(main) + ' across ' + main.total + ' matches'
      : 'Tracked public tournaments',
  }
}
export async function renderCard(
  data: Preview | CareerCard | ReturnType<typeof statsCard>,
  fullDraft = false,
) {
  const height = fullDraft ? 1000 : 480
  const scale = fullDraft ? 1.5 : 1
  const canvas = createCanvas(1200 * scale, height * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    maxWidth: number,
    color = white,
    face = body,
    align: 'center' | 'left' | 'right' = 'left',
  ) {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.font = (face === display ? '700 ' : '600 ') + size + 'px ' + face
    const width = ctx.measureText(str).width
    if (width > maxWidth)
      ctx.font =
        (face === display ? '700 ' : '600 ') + Math.floor((size * maxWidth) / width) + 'px ' + face
    ctx.fillText(str, x, y, maxWidth)
  }
  function line(x: number, y: number, w: number, color = '#ffffff38', h = 2) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function fade(x: number, y: number, x2: number, y2: number, stops: [number, string][]) {
    const gradient = ctx.createLinearGradient(x, y, x2, y2)
    for (const [at, c] of stops) gradient.addColorStop(at, c)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1200, 480)
  }
  async function background(asset = banner) {
    const img = await image(asset)
    if (asset === banner) ctx.drawImage(img, 324, -8, 936, 527)
    else ctx.drawImage(img, 642, -12, 558, 558)
    fade(0, 0, 1200, 0, [
      [0, ink],
      [0.47, ink],
      [0.54, '#101319fa'],
      [0.75, '#10131925'],
      [1, '#10131900'],
    ])
    fade(0, 130, 0, 480, [
      [0, '#10131900'],
      [0.57, '#10131932'],
      [1, '#101319e8'],
    ])
  }
  async function portrait(code: string | null, x: number, y: number, r: number) {
    const img = await image(legendArt(code))
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2)
    ctx.restore()
    ctx.strokeStyle = '#ffffff44'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  async function header(section: string) {
    ctx.drawImage(await image('/icon.svg'), 43, 33, 48, 48)
    text('Riftline', 101, 72, 44, 142, gold, display)
    line(237, 42, 2, '#ffffff50', 32)
    text(section, 261, 69, 30, 670, white)
    if (data.stale) text('Saved results', 1152, 69, 27, 208, gold, body, 'right')
  }
  function stats(list: [string, string][], y = 276) {
    for (const [i, [key, value]] of list.entries()) {
      const x = 48 + i * 242
      if (i) line(x - 29, y - 20, 2, '#ffffff2d', 99)
      text(key, x, y, 29, 190, muted)
      text(value, x, y + 73, 70, 185, i === 0 ? gold : white, display)
    }
  }
  function footer(str: string, color = muted) {
    line(48, 391, 1104)
    text(str, 48, 447, 33, 1100, color)
  }
  line(0, 0, 1200, ink, height)
  if (data.kind === 'draft') {
    await header('European Regional Championship')
    text('Foil plated Legend draft', 45, 151, 64, 770, white, display)
    text(fullDraft ? 'All 58 picks' : 'First 10 picks', 1152, 147, 32, 300, gold, body, 'right')
    for (const [i, group] of draftGroups.entries()) {
      if (!fullDraft && i > 0) break
      const y = 180 + i * 126
      const w = fullDraft ? 101 : 111
      const start = fullDraft ? 146 : 48
      if (fullDraft) {
        line(48, y, 88, group.color + '20', 116)
        text('Picks', 92, y + 45, 18, 80, group.color, body, 'center')
        text(group.range, 92, y + 83, 32, 80, group.color, display, 'center')
      }
      for (const [j, pick] of group.items.entries()) {
        const x = start + j * w
        const size = w - 7
        ctx.drawImage(await image(legendArt(pick.code)), x, y, size, size)
        line(x, y, 29, group.color, 25)
        text(String(pick.rank), x + 14.5, y + 20, 21, 26, ink, display, 'center')
        const center = x + size / 2
        text(
          legendName(pick.code),
          center,
          y + size + (fullDraft ? 21 : 36),
          fullDraft ? 22 : 26,
          size,
          white,
          display,
          'center',
        )
      }
    }
    if (fullDraft) {
      line(48, 946, 1104)
      text('Pick order from Riftbound Organized Play', 48, 981, 21, 660, muted)
      text(domain, 1152, 981, 21, 360, gold, body, 'right')
    } else footer('See all 58 picks and the players who drafted them')
  } else if (data.kind === 'history') {
    await background(data.code ? legendArt(data.code) : banner)
    await header('Historical Legend stats')
    text(data.name, 46, 184, 84, 790, white, display)
    stats([
      ['Win rate', data.rate],
      ['Record', data.record],
      ['Matches', String(data.matches)],
    ])
    footer(data.note, white)
  } else if (data.kind === 'career') {
    await background(data.legend ? legendArt(data.legend) : undefined)
    await header('Player profile')
    text(data.name, 46, 185, 90, 730, white, display)
    stats([
      ['Events', String(data.events)],
      ['Record', data.record],
      ['Win rate', data.rate],
    ])
    footer(data.note, white)
  } else if (data.kind === 'event') {
    await background()
    await header('Riftbound')
    text(data.heading, 47, 187, 84, 1030, white, display)
    text(data.sub, 48, 261, 34, 1060, gold)
    footer(data.note, white)
  } else if (data.kind === 'player') {
    await background(legendArt(data.player.legend))
    await header(data.caption + (data.after ? '   /   After round ' + data.after : ''))
    text(data.player.name, 46, 166, 93, 695, white, display)
    text(data.legend, 49, 221, 37, 687, muted)
    stats(
      [
        ['Rank', data.field && data.points != null ? data.rank + ' / ' + data.field : data.rank],
        ['Record', data.record],
        ['Points', String(data.points ?? '—')],
      ],
      286,
    )
    footer(data.sub, white)
  } else if (data.kind === 'match') {
    const sides = [data.a, data.b]
    await Promise.all(
      sides.map(async (s, i) => {
        if (!s) return
        const img = await image(legendArt(s.player.legend))
        ctx.drawImage(img, i ? 690 : -30, -18, 540, 540)
      }),
    )
    fade(0, 0, 1200, 0, [
      [0, '#10131933'],
      [0.16, '#10131955'],
      [0.42, ink],
      [0.58, ink],
      [0.84, '#10131955'],
      [1, '#10131933'],
    ])
    fade(0, 0, 0, 480, [
      [0, ink],
      [0.24, '#10131918'],
      [0.43, '#10131909'],
      [0.72, '#101319ef'],
      [1, ink],
    ])
    await header(data.caption + '   /   ' + data.detail)
    text(data.state, 600, 170, 34, 230, data.state === 'Live' ? green : gold, body, 'center')
    text(data.result, 600, 297, 139, 296, white, display, 'center')
    sides.forEach((side, i) => {
      if (!side) return
      const x = i ? 922 : 278
      const won = data.winner === (i ? 'b' : 'a') || data.winner === 'bye'
      text(side.player.name, x, 380, 68, 490, won ? gold : white, display, 'center')
      const s = side.standing
      text(
        [legendName(side.player.legend), s && '#' + s.rank, s && record(s)]
          .filter(Boolean)
          .join('  ·  '),
        x,
        439,
        32,
        515,
        muted,
        body,
        'center',
      )
    })
  } else if (data.kind === 'legends') {
    await header(data.caption + '   /   Legends')
    text(data.heading, 47, 151, 61, 615, white, display)
    text(data.note, 1152, 148, 28, 475, muted, body, 'right')
    for (const [i, row] of data.rows.entries()) {
      const y = 225 + i * 94
      line(48, y - 46, 1104)
      await portrait(row.code, 86, y, 33)
      text(legendName(row.code), 147, y + 15, 46, 300, white, display)
      text(row.players + (row.players === 1 ? ' player' : ' players'), 470, y + 11, 30, 213, muted)
      text(row.record, 790, y + 14, 41, 175, white, display, 'center')
      text(row.rate + ' WR', 1150, y + 14, 42, 230, gold, display, 'right')
    }
    if (!data.rows.length) text('Awaiting match results', 48, 288, 42, 1100, muted)
    if (data.rows.length === 2) footer('Win rates across all reported matches · Excludes byes')
  } else if (data.kind === 'standings') {
    await header(data.caption + '   /   ' + data.section)
    text(data.after, 47, 154, 65, 770, white, display)
    text(data.field + ' ranked players', 1151, 152, 31, 400, muted, body, 'right')
    for (const [i, { player, standing: s }] of data.leaders.entries()) {
      const y = 225 + i * 94
      line(48, y - 46, 1104)
      text('#' + s.rank, 48, y + 17, 50, 80, gold, display)
      await portrait(player.legend, 177, y, 33)
      text(player.name, 239, y + 15, 47, 395, white, display)
      text(legendName(player.legend), 648, y + 11, 30, 174, muted)
      text(record(s), 884, y + 14, 43, 164, white, display, 'center')
      text(s.points + ' pts', 1150, y + 14, 42, 160, gold, display, 'right')
    }
    if (!data.field) text('Awaiting official results', 48, 288, 42, 1100, muted)
  } else if (data.kind === 'schedule') {
    await header(data.caption)
    text('Tournament schedule', 47, 165, 77, 960, white, display)
    for (const [i, d] of data.days.entries()) {
      const x = 48 + 380 * i
      line(x, 215, 334, '#ffffff40', 6)
      line(x, 215, (334 * d.n) / d.max, gold, 6)
      text(d.date, x, 282, 34, 334, gold)
      text(d.name, x, 356, 63, 340, white, display)
      text(d.status, x, 422, 34, 335, muted)
    }
  } else if (data.kind === 'bracket') {
    await background(data.champion ? legendArt(data.champion.legend) : banner)
    await header(data.caption + '   /   Top 8')
    text(data.heading, 47, 184, 93, 740, white, display)
    text(data.subtitle, 48, 248, 43, 770, gold)
    if (!data.published) {
      for (const [i, p] of data.entries.entries()) await portrait(p.legend, 87 + i * 93, 330, 36)
      footer(
        data.entries.length === 8
          ? '#1 ' +
              data.entries[0].name +
              '   ·   #2 ' +
              data.entries[1].name +
              '   ·   #3 ' +
              data.entries[2].name
          : 'Awaiting official pairings',
      )
    } else {
      const decided = data.winners
      for (let n = 0; n < 7; n++) line(48 + n * 91, 315, 80, n < decided ? gold : '#ffffff48', 10)
      footer(
        data.champion
          ? legendName(data.champion.legend) + '   ·   7 matches decided'
          : 'Single elimination   ·   ' + (7 - decided) + ' matches left',
      )
    }
  } else if (data.kind === 'players') {
    await background()
    await header(data.caption)
    text(data.heading, 46, 192, 100, 720, white, display)
    stats([
      ['Entrants', String(data.count)],
      ['Active', String(data.active)],
      ['Dropped', String(data.dropped)],
    ])
    footer(
      data.following ? 'Your follows stay on your device' : 'Search by player, Riot ID or legend',
    )
  } else {
    await background()
    await header(data.caption)
    text(data.heading, 46, 188, 107, 711, white, display)
    text(
      data.stage + '   /   ' + data.state,
      48,
      241,
      36,
      677,
      data.state === 'Live' ? green : muted,
    )
    const s = data.stats
    stats(
      [
        ['Reported', s.reported + ' / ' + s.total],
        ['Remaining', String(s.left)],
        ['Players', String(data.players)],
      ],
      304,
    )
    line(48, 428, 1104, '#ffffff38', 10)
    if (s.total) line(48, 428, (1104 * s.reported) / s.total, gold, 10)
  }
  return fullDraft ? canvas.encode('png') : canvas.encode('jpeg', 92)
}

export async function card({ searchParams }: URL) {
  const where = parseLocation(Object.fromEntries(searchParams))
  const download = where.prizes === 'draft' && searchParams.get('download') === 'png'
  const profile = searchParams.get('profile')
  const career = profile && !download ? await readCareer(profile) : null
  if (profile && !career && !download) return new Response(null, { status: 404 })
  const data =
    !download && searchParams.has('overview')
      ? overviewCard(
          await readOverview(),
          parseLocation({ tour: searchParams.get('overview') }).tour,
        )
      : !download && searchParams.has('stats')
        ? statsCard(await readStats(), statsSearch(Object.fromEntries(searchParams)))
        : career
          ? profileCard(career)
          : download
            ? draftPreview
            : preview(await withHistory(where.tour ? WORLDS : where.event), where)
  // Cache only resolved public views. Ignore arbitrary query strings and stale client version hints.
  const key = download ? 'eu-draft.png' : JSON.stringify(data)
  let buffer = cache.get(key)
  if (!buffer) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value!)
    buffer = renderCard(data, download).catch((error) => {
      cache.delete(key)
      throw error
    })
    cache.set(key, buffer)
  }
  return new Response(new Uint8Array(await buffer), {
    headers: download
      ? {
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="riftline-eu-draft.png"',
          'Cache-Control': 'public,max-age=86400',
        }
      : { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public,max-age=30,must-revalidate' },
  })
}
