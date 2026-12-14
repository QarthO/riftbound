import { createIsomorphicFn } from '@tanstack/react-start'
import { infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query'
import type { readPage } from './server/directory'
const load = createIsomorphicFn()
  .server(async ({ params }: { params: string; signal: AbortSignal }) =>
    (await import('./server/directory')).readPage(new URLSearchParams(params)),
  )
  .client(async ({ params, signal }: { params: string; signal: AbortSignal }) => {
    const res = await fetch('/api/players?' + params, { signal })
    if (!res.ok) throw Error('Player directory unavailable')
    return res.json() as ReturnType<typeof readPage>
  })
export const directoryQuery = (q = '', event = '', legend = '', sort = '', asc = false) =>
  infiniteQueryOptions({
    queryKey: ['directory', q, event, legend, sort, asc],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      load({
        signal,
        params: String(
          new URLSearchParams({
            view: 'directory',
            q,
            event,
            legend,
            sort,
            asc: asc ? '1' : '0',
            offset: String(pageParam),
          }),
        ),
      }),
    getNextPageParam: (last) => last.next,
    placeholderData: keepPreviousData,
    staleTime: 60000,
    gcTime: 120000,
    refetchInterval: (query) => (query.state.data?.pages[0]?.refreshing ? 2000 : 120000),
  })
