import { createClient } from 'redis'
// Cache failures are independent. A stalled DB must never block score updates.
export async function optional<T>(name: string, run: () => Promise<T>): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 4000)
      }),
    ])
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : ''
    console.warn('[scores] ' + name + ' unavailable', /^[A-Z0-9_]+$/.test(code) ? code : '')
  } finally {
    clearTimeout(timer)
  }
}

export const redis = process.env.REDIS_URL
  ? createClient({
      url: process.env.REDIS_URL,
      socket: { connectTimeout: 2500, reconnectStrategy: false },
      disableOfflineQueue: true,
    }).on('error', () => console.warn('[scores] Redis disconnected'))
  : undefined

let connecting: Promise<void> | undefined
export async function connect() {
  if (!redis) throw Error('Missing Redis')
  if (!redis.isReady)
    await (connecting ??= redis
      .connect()
      .then(() => {})
      .finally(() => {
        connecting = undefined
      }))
  return redis
}
