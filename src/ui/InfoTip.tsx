import { Popover } from '@base-ui/react/popover'
import { Info } from 'lucide-react'
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="tieInfo" aria-label={label} openOnHover>
        <Info size={16} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="tiePosition" sideOffset={6} collisionPadding={12}>
          <Popover.Popup className="tieHelp" aria-label={label}>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
