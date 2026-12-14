import { BottomSheet, InSheet } from './BottomSheet'
import { Drawer } from '@base-ui/react/drawer'
import { Popover } from '@base-ui/react/popover'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { useContext, useState } from 'react'
import { DayPicker } from 'react-day-picker'
import 'react-day-picker/style.css'

export function calendarDay(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function DatePicker({
  value,
  change,
  prefix,
}: {
  value: string
  change: (date: string) => void
  prefix?: string
}) {
  const [open, setOpen] = useState(false)
  const day = value ? new Date(value + 'T12:00:00') : undefined
  const label =
    day?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ??
    'Any date'
  function select(d: Date) {
    change(calendarDay(d))
    setOpen(false)
  }
  const inSheet = useContext(InSheet)
  const title = prefix ? prefix + ' date' : 'Starting from'
  const trigger = (
    <>
      <CalendarDays size={16} />
      <span>
        <small>{day ? (prefix ?? 'From') : ''} </small>
        {label}
      </span>
      <ChevronDown size={15} />
    </>
  )
  const calendar = (
    <>
      <DayPicker
        autoFocus
        mode="single"
        required
        selected={day}
        defaultMonth={day}
        onSelect={select}
        fixedWeeks
        showOutsideDays
      />
      <div>
        <button
          onClick={() => {
            change('')
            setOpen(false)
          }}
        >
          Any date
        </button>
        {[[-30, '30 days ago'], [0, 'Today'], ...(prefix ? [] : [[7, 'In a week']])].map(
          ([offset, label]) => (
            <button
              key={label}
              onClick={() => {
                const date = new Date()
                date.setDate(date.getDate() + Number(offset))
                select(date)
              }}
            >
              {label}
            </button>
          ),
        )}
      </div>
    </>
  )
  if (inSheet)
    return (
      <Drawer.Root swipeDirection="down" open={open} onOpenChange={setOpen}>
        <Drawer.Trigger
          className="filterTrigger dateTrigger"
          aria-label={(prefix ?? 'Events from') + ' ' + label}
        >
          {trigger}
        </Drawer.Trigger>
        <BottomSheet title={title}>
          <div className="dateMenu sheetCalendar">{calendar}</div>
        </BottomSheet>
      </Drawer.Root>
    )
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className="filterTrigger dateTrigger"
        aria-label={(prefix ?? 'Events from') + ' ' + label}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="filterPosition"
          align="start"
          sideOffset={6}
          collisionPadding={8}
        >
          <Popover.Popup className="dateMenu" aria-label={prefix ?? 'Events from'}>
            {calendar}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
