import { createTableHook, tableFeatures, type ColumnDef } from '@tanstack/react-table'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useState, type RefObject } from 'react'

const features = tableFeatures({})
const { useAppTable } = createTableHook({ features })
export type ListColumn<T extends object> = ColumnDef<typeof features, T>

// Keep the document scroll and native sticky headers. Before hydration, use
// the same first rows and spacer on the server and client.
export function useWindowTable<T extends object>(
  data: T[],
  columns: ListColumn<T>[],
  getRowId: (row: T) => string,
  body: RefObject<HTMLElement | null>,
  height: number,
  more?: () => void,
) {
  const table = useAppTable({ columns, data, getRowId })
  const rows = table.getRowModel().rows
  const [offset, setOffset] = useState<number>()
  useEffect(() => {
    const el = body.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => setOffset(el.getBoundingClientRect().top + window.scrollY)
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    observer.observe(el)
    update()
    return () => observer.disconnect()
  }, [body])
  const virtual = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => height,
    overscan: 8,
    scrollMargin: offset ?? 0,
    getItemKey: (i) => rows[i].id,
    enabled: offset != null,
  })
  const visible = virtual.getVirtualItems()
  const start = visible[0]?.index ?? 0
  const end = visible.length ? visible[visible.length - 1].index + 1 : Math.min(rows.length, 18)
  useEffect(() => {
    if (!more || offset == null || end < rows.length - 4) return
    // If a location query is sparse, pace continuation through empty cursor
    // pages. Cancel it immediately when the search changes.
    if (!rows.length) {
      const handle = setTimeout(more, 1200)
      return () => clearTimeout(handle)
    }
    more()
  }, [offset, end, rows.length, more])
  return {
    headers: table.getFlatHeaders(),
    rows: rows.slice(start, end),
    before: start * height,
    after: (rows.length - end) * height,
  }
}
