import { observeBrowser } from './browser-timing'
import { createRouter } from '@tanstack/react-router'
import { routerWithDbClient } from '@tanstack/react-router-with-db'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { DbClient } from '@tanstack/react-db'
import { QueryClient } from '@tanstack/react-query'
import { rewrite } from './paths'
import { routeTree } from './routeTree.gen'
export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 30000 } },
  })
  const dbClient = new DbClient({ queryClient })
  const router = createRouter({
    routeTree,
    rewrite,
    // Riot match IDs exceed Number.MAX_SAFE_INTEGER. Keep URL values as text.
    parseSearch: (search) => Object.fromEntries(new URLSearchParams(search)),
    stringifySearch: (values) => {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(values))
        if (value != null) params.set(key, String(value))
      return params.size ? '?' + params : ''
    },
    context: { queryClient, dbClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultStructuralSharing: true,
  })
  setupRouterSsrQueryIntegration({ router, queryClient })
  if (import.meta.env.PROD && !import.meta.env.SSR) observeBrowser(router)
  return routerWithDbClient(router, dbClient)
}
declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
