import { notFound } from '@tanstack/react-router'

export function pageNumber(value: string) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) throw notFound()
  return Number(value)
}

export function PageLinks({
  base,
  page,
  count,
}: {
  base: 'players' | 'events'
  page: number
  count: number
}) {
  const path = '/' + base + '/page/'
  return (
    <nav
      className="browseNav"
      aria-label={base === 'players' ? 'Player directory' : 'Event directory'}
    >
      {page > 1 && (
        <a href={path + (page - 1)} rel="prev">
          ← Previous
        </a>
      )}
      <span>
        Page {page} of {count}
      </span>
      {page < count && (
        <a href={path + (page + 1)} rel="next">
          Next →
        </a>
      )}
    </nav>
  )
}
