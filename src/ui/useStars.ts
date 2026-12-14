import { useEffect, useState } from 'react'
const STORAGE = 'riftline.na26.stars'
export function useStars() {
  const [saved, set] = useState<Set<string>>(new Set())
  useEffect(() => {
    function read() {
      try {
        const list: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? '[]')
        if (Array.isArray(list)) set(new Set(list.filter((id) => typeof id === 'string')))
      } catch {
        /* private browsing */
      }
    }
    read()
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [])
  return {
    saved,
    toggle: (id: string) => {
      const next = new Set(saved)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      set(next)
      try {
        localStorage.setItem(STORAGE, JSON.stringify([...next]))
      } catch {
        /* keep in memory */
      }
    },
  }
}
