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
import { ScoresUnavailable, type Snapshot, type Match, type Tournament } from './model'
import { NA } from './events'
export const forecastKey = (event: Tournament, scope?: string) =>
  [
    'forecast',
    event.info?.id ?? NA,
    scope,
    event.updatedAt,
    event.matches.length,
    event.matches.filter((m) => m.result).length,
    event.rounds.findLast((r) => r.standings.length)?.number,
  ] as const

async function fetchScores(id: string): Promise<Snapshot> {
  const response = await fetch('/api/scores?event=' + id)
  if (!response.ok) throw new ScoresUnavailable(response.status === 404 ? 404 : 503)
  return response.json()
}
const getScores = createIsomorphicFn()
  .server(async (id: string) => (await import('./server/store')).withHistory(id))
  .client((id: string) => fetchScores(id))
export const scores = (id = NA) =>
  queryOptions({
    queryKey: ['scores', id] as const,
    queryFn: () => getScores(id),
    retry: (count, error) =>
      !(error instanceof ScoresUnavailable && error.status === 404) && count < 1,
    staleTime: 65000,
    refetchInterval: 75000,
  })
const makeCollection = (id: string) =>
  collectionOptions('matches-' + id, (client) =>
    queryCollectionOptions({
      id: 'matches-' + id,
      getKey: (m: Match) => m.id,
      queryKey: scores(id).queryKey,
      queryClient: client.requireDependency<QueryClient>('queryClient'),
      queryFn: () => getScores(id),
      select: (snapshot: Snapshot) => snapshot.event.matches,
      staleTime: Infinity,
    }),
  )
export function useScores(id = NA) {
  const matchCollection = useMemo(() => makeCollection(id), [id])
  const client = useQueryClient()
  const { data, isError } = useSuspenseQuery(scores(id))
  const rows = useLiveQuery({
    queryKey: ['live-matches', id],
    query: (q) => q.from({ match: matchCollection }),
  })
  useEffect(() => {
    const stream = window.EventSource ? new EventSource('/api/stream?event=' + id) : undefined
    if (stream)
      stream.onmessage = (e) => {
        const current = client.getQueryData(scores(id).queryKey)
        if (e.data !== current?.checkedAt + '|' + Number(current?.stale))
          void client.invalidateQueries({ queryKey: scores(id).queryKey })
      }
    restoreView()
    const stop = import.meta.env.PROD ? watchUpdates(stream) : undefined
    return () => {
      stop?.()
      stream?.close()
    }
  }, [client, id])
  const event = useMemo(
    () =>
      rows.isReady && rows.data.length === data.event.matches.length
        ? { ...data.event, matches: rows.data }
        : data.event,
    [data.event, rows.isReady, rows.data],
  )
  return { ...data, event, stale: isError || data.stale }
}
