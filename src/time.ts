const formats = new Map<string, Intl.DateTimeFormat>()
// Announced calendar dates have no start instant. Converting midnight UTC
// would move these tournaments to the previous day for western viewers.
export function localDate(value: string, zone: string, options: Intl.DateTimeFormatOptions) {
  const timeZone = value.length === 10 ? 'UTC' : zone
  const key = timeZone + JSON.stringify(options)
  let formatter = formats.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone })
    if (formats.size >= 96) formats.delete(formats.keys().next().value!)
    formats.set(key, formatter)
  }
  return formatter.format(new Date(value))
}
export function dayKey(value: string, zone: string) {
  if (value.length === 10) return value
  const [month, day, year] = localDate(value, zone, {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  }).split('/')
  return [year, month, day].join('-')
}
export const shortDate = (value: string, zone: string) =>
  localDate(value, zone, { month: 'short', day: 'numeric' })
export const clockTime = (value: string, zone: string) =>
  localDate(value, zone, { hour: 'numeric', minute: '2-digit' })
export function validZone(zone: string | null) {
  if (!zone || zone.length > 80) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}
