import { createFileRoute } from '@tanstack/react-router'
import { readDirectory, readStats } from '../server/store'
import { sitemapPaths, sitemapXml } from '../server/sitemap'

let cached: { key: string; paths: string[] } | undefined
export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const [directory, stats] = await Promise.all([readDirectory(), readStats()])
        const key = directory.revision + ':' + stats.revision
        if (cached?.key !== key) cached = { key, paths: sitemapPaths(directory, stats) }
        const xml = sitemapXml(cached.paths, new URL(request.url).searchParams.get('part'))
        if (!xml) return new Response(null, { status: 404 })
        return new Response(xml, {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public,max-age=900,stale-while-revalidate=3600',
          },
        })
      },
    },
  },
})
