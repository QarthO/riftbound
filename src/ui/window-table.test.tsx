// @vitest-environment jsdom
import { it, expect, vi } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { useWindowTable } from './useWindowTable'

it('windows rows against the document and asks for another page only near the end', async () => {
  const more = vi.fn()
  const rows = Array.from({ length: 100 }, (_, i) => ({ id: String(i) }))
  function List() {
    const body = useRef<HTMLDivElement>(null)
    const table = useWindowTable(rows, [{ accessorKey: 'id' }], (p) => p.id, body, 60, more)
    return (
      <div ref={body}>
        {table.rows.map((r) => (
          <span key={r.id}>{r.id}</span>
        ))}
      </div>
    )
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('scrollTo', vi.fn())
  try {
    const result = render(<List />)
    expect(result.queryByText('0')).toBeTruthy()
    expect(result.queryByText('99')).toBeNull()
    expect(more).not.toHaveBeenCalled()
    vi.stubGlobal('scrollY', 5300)
    fireEvent.scroll(window)
    await waitFor(() => expect(result.queryByText('99')).toBeTruthy())
    expect(result.queryByText('0')).toBeNull()
    expect(more).toHaveBeenCalledTimes(1)
    result.unmount()
  } finally {
    vi.unstubAllGlobals()
  }
})
