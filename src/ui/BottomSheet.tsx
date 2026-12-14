import { Drawer } from '@base-ui/react/drawer'
import { X } from 'lucide-react'
import { createContext, type ReactNode } from 'react'

export const InSheet = createContext(false)

export function BottomSheet({
  title,
  children,
  actions,
  closeLabel,
}: {
  title: string
  children: ReactNode
  actions?: ReactNode
  closeLabel?: string
}) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop className="drawerShade" />
      <Drawer.Viewport className="drawerViewport">
        <Drawer.Popup className="drawerPanel">
          <div className="drawerGrip" />
          <div className="drawerHeading">
            <Drawer.Title>{title}</Drawer.Title>
            <Drawer.Close
              className="icon"
              aria-label={closeLabel ?? 'Close ' + title.toLowerCase()}
            >
              <X size={20} />
            </Drawer.Close>
          </div>
          <Drawer.Content className="drawerFields">
            <InSheet value={true}>{children}</InSheet>
          </Drawer.Content>
          {actions && <div className="drawerActions">{actions}</div>}
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  )
}
