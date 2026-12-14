import { expect, it } from 'vitest'
import { compactName } from './events'
import { clockTime, dayKey, validZone } from './time'
it('retains event and venue with no repeated city or embedded venue clock', () => {
  const city = 'Stuttgart, BW, DE'
  expect(compactName({ city, name: 'Nexus Night - Crossroads - Stuttgart - 18:00 Uhr' })).toBe(
    'Nexus Night · Crossroads',
  )
  expect(compactName({ city, name: 'Regional Qualifier · Stuttgart' })).toBe(
    'Regional Qualifier · Stuttgart',
  )
  expect(compactName({ city, name: '2-Headed League - Day 2' })).toBe('2-Headed League · Day 2')
})
it('respects DST, calendar dates, and midnight on both sides of UTC', () => {
  expect(dayKey('2027-01-02', 'America/Los_Angeles')).toBe('2027-01-02')
  expect(dayKey('2026-12-14T00:15:00Z', 'America/New_York')).toBe('2026-12-13')
  expect(dayKey('2026-12-14T17:00:00Z', 'Asia/Shanghai')).toBe('2026-12-15')
  expect(clockTime('2026-03-08T06:30:00Z', 'America/New_York')).toBe('1:30 AM')
  expect(clockTime('2026-03-08T07:30:00Z', 'America/New_York')).toBe('3:30 AM')
  expect(validZone('Invalid/Zone')).toBe('UTC')
})
