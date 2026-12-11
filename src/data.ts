import { createIsomorphicFn } from '@tanstack/react-start'
import { collectionOptions, useLiveQuery } from '@tanstack/react-db'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import {
  queryOptions,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { restoreView, watchUpdates } from './updates'
import type { Snapshot, Match } from './model'
export async function fetchScores(refresh = false): Promise<Snapshot> {
  const response = await fetch('/api/scores' + (refresh ? '?refresh=1' : ''))
  if (!response.ok) throw Error('Could not refresh scores')
  return response.json()
}
const getScores = createIsomorphicFn()
  .server(async () => (await import('./server/store')).readSnapshot())
  .client(() => fetchScores())
export const scores = queryOptions({
  queryKey: ['scores'],
  queryFn: () => getScores(),
  staleTime: 65000,
  refetchInterval: 75000,
})
const matchCollection = collectionOptions('matches', (client) =>
  queryCollectionOptions({
    id: 'matches',
    getKey: (m: Match) => m.id,
    queryKey: scores.queryKey,
    queryClient: client.requireDependency<QueryClient>('queryClient'),
    queryFn: () => getScores(),
    select: (snapshot: Snapshot) => snapshot.event.matches,
    staleTime: Infinity,
  }),
)
export function useScores() {
  const client = useQueryClient()
  const { data, isError } = useSuspenseQuery(scores)
  const rows = useLiveQuery({
    queryKey: ['live-matches'],
    query: (q) => q.from({ match: matchCollection }),
  })
  useEffect(() => {
    const stream = window.EventSource ? new EventSource('/api/stream') : undefined
    if (stream)
      stream.onmessage = (e) => {
        const current = client.getQueryData(scores.queryKey)
        if (e.data !== current?.checkedAt + '|' + Number(current?.stale))
          void client.invalidateQueries({ queryKey: scores.queryKey })
      }
    restoreView()
    const stop = import.meta.env.PROD ? watchUpdates(stream) : undefined
    return () => {
      stop?.()
      stream?.close()
    }
  }, [client])
  const event = useMemo(
    () =>
      rows.isReady && rows.data.length === data.event.matches.length
        ? { ...data.event, matches: rows.data }
        : data.event,
    [data.event, rows.isReady, rows.data],
  )
  return { ...data, event, stale: isError || data.stale }
}
