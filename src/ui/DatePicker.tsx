import { Popover } from '@base-ui/react/popover'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { useState } from 'react'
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
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className="filterTrigger dateTrigger"
        aria-label={(prefix ?? 'Events from') + ' ' + label}
      >
        <CalendarDays size={16} />
        <span>
          {prefix && <small>{prefix} </small>}
          {label}
        </span>
        <ChevronDown size={15} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="filterPosition"
          align="start"
          sideOffset={6}
          collisionPadding={8}
        >
          <Popover.Popup className="dateMenu" aria-label={prefix ?? 'Events from'}>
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
              {prefix && (
                <button
                  onClick={() => {
                    change('')
                    setOpen(false)
                  }}
                >
                  Any date
                </button>
              )}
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
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
