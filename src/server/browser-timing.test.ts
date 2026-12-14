import { expect, it } from 'vitest'
import { browserTiming } from './browser-timing'
import { pageFor } from '../browser-timing'
it('only accepts bounded same-origin browser measurements', async () => {
  const send = async (value: unknown, site = 'same-origin') => {
    const body = JSON.stringify(value)
    return (
      await browserTiming(
        new Request('https://riftline.gg/api/performance', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': String(body.length),
            'sec-fetch-site': site,
          },
          body,
        }),
      )
    ).status
  }
  expect(
    await send([
      ['route', 'matches', 78],
      ['api.scores', 'matches', 53, 8],
    ]),
  ).toBe(204)
  expect(await send([['route', 'player name', 31]])).toBe(400)
  expect(await send([['arbitrary', 'home', 50]])).toBe(400)
  expect(await send([['route', 'home', -2]])).toBe(400)
  expect(await send([['route', 'home', 50]], 'cross-site')).toBe(403)
  expect(pageFor(new URL('https://riftline.gg/events/1234/matches?player=111'))).toBe('player')
  expect(pageFor(new URL('https://riftline.gg/players/page/2'))).toBe('players')
  expect(pageFor(new URL('https://riftline.gg/events/page/2'))).toBe('events')
  expect(pageFor(new URL('https://riftline.gg/players/1234'))).toBe('profile')
})
