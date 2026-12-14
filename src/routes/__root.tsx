import { domain } from '../site'
import { overviewQuery } from '../overview-query'
import type { QueryClient } from '@tanstack/react-query'
import type { DbClient } from '@tanstack/react-db'
import { createRootRouteWithContext, HeadContent, Scripts } from '@tanstack/react-router'
import css from '../styles.css?url'
export const Route = createRootRouteWithContext<{ queryClient: QueryClient; dbClient: DbClient }>()(
  {
    loader: ({ context }) => {
      // Hydrate the header for direct visits. Its polling query owns subsequent
      // refreshes and must not hold up unrelated client-side navigations.
      if (import.meta.env.SSR) return context.queryClient.prefetchQuery(overviewQuery)
    },
    head: () => ({
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#101115' },
      ],
      links: [
        { rel: 'icon', href: '/icon.svg' },
        { rel: 'stylesheet', href: css },
      ],
    }),
    shellComponent: ({ children }) => (
      <html lang="en">
        <head>
          <HeadContent />
          {import.meta.env.PROD && (
            <script
              defer
              src="https://traffic.qdev.gg/kiln-observability.js"
              data-website-id="09c48ebc-3491-4ba1-a5b7-43625cef2203"
              data-domains={domain}
              data-exclude-search="true"
              data-exclude-hash="true"
              data-do-not-track="true"
            />
          )}
        </head>
        <body>
          {children}
          <Scripts />
        </body>
      </html>
    ),
    errorComponent: () => (
      <main className="empty">
        <h1>Scores are unavailable</h1>
        <p>We’ll retry the event feed on your next visit.</p>
        <a href="/">Try again</a>
      </main>
    ),
    notFoundComponent: () => (
      <main className="empty">
        <h1>Page not found</h1>
        <a href="/">Riftline home</a>
      </main>
    ),
  },
)
