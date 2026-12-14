import { Drawer } from '@base-ui/react/drawer'
import { BottomSheet } from './BottomSheet'
import { SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'

export function FilterDrawer({
  children,
  active,
  reset,
  results,
  apply,
  label = 'Filters and sorting',
}: {
  children: ReactNode
  active: boolean
  reset: () => void
  results?: number
  apply?: string
  label?: string
}) {
  return (
    <Drawer.Root swipeDirection="down">
      <Drawer.Trigger
        className={apply ? 'directoryAction mobileFilters' : 'directoryAction'}
        aria-label={label}
        data-active={active}
      >
        <SlidersHorizontal size={19} />
      </Drawer.Trigger>
      <BottomSheet
        title="Filters"
        actions={
          <>
            <button onClick={reset}>Reset</button>
            <Drawer.Close>
              {apply ?? (
                <>
                  Show {results} {results === 1 ? 'player' : 'players'}
                </>
              )}
            </Drawer.Close>
          </>
        }
      >
        {children}
      </BottomSheet>
    </Drawer.Root>
  )
}
