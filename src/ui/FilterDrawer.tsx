import { Drawer } from '@base-ui/react/drawer'
import { SlidersHorizontal, X } from 'lucide-react'
import type { ReactNode } from 'react'

export function FilterDrawer({
  children,
  active,
  reset,
  results,
}: {
  children: ReactNode
  active: boolean
  reset: () => void
  results: number
}) {
  return (
    <Drawer.Root swipeDirection="down">
      <Drawer.Trigger
        className="directoryAction"
        aria-label="Filters and sorting"
        data-active={active}
      >
        <SlidersHorizontal size={19} />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawerShade" />
        <Drawer.Viewport className="drawerViewport">
          <Drawer.Popup className="drawerPanel">
            <div className="drawerGrip" />
            <div className="drawerHeading">
              <Drawer.Title>Filters</Drawer.Title>
              <Drawer.Close className="icon" aria-label="Close filters">
                <X size={20} />
              </Drawer.Close>
            </div>
            <Drawer.Content className="drawerFields">{children}</Drawer.Content>
            <div className="drawerActions">
              <button onClick={reset}>Reset</button>
              <Drawer.Close>
                Show {results} {results === 1 ? 'player' : 'players'}
              </Drawer.Close>
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
