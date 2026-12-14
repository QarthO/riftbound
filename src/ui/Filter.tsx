import { Combobox } from '@base-ui/react/combobox'
import { Check, ChevronDown, Search } from 'lucide-react'
import { normalizeSearch } from '../presentation'
import { Portrait } from '../legends'

type Choice = {
  value: string
  label: string
  short?: string
  suffix?: string
  detail?: string
  legend?: string
}

function choiceLabel(item: Choice) {
  return item.suffix ? item.label + ' ' + item.suffix : item.label
}

export function Filter({
  label,
  options,
  value,
  onChange,
  active = false,
  className = '',
}: {
  label: string
  options: Choice[]
  value: string
  onChange: (value: string) => void
  active?: boolean
  className?: string
}) {
  const selected = options.find((item) => item.value === value)
  const title = selected ? choiceLabel(selected) : value
  return (
    <Combobox.Root
      items={options}
      value={selected ?? null}
      onValueChange={(item) => {
        if (item) onChange(item.value)
      }}
      isItemEqualToValue={(a, b) => a.value === b.value}
      filter={(item, query) =>
        normalizeSearch(choiceLabel(item) + ' ' + (item.detail ?? '')).includes(
          normalizeSearch(query),
        )
      }
      autoHighlight
    >
      <Combobox.Trigger
        className={'filterTrigger ' + className}
        aria-label={label + ' · ' + title}
        title={title}
        data-active={active}
      >
        <span className="fullLabel">{selected?.label ?? value}</span>
        <span className="shortLabel">{selected?.short ?? selected?.label ?? value}</span>
        {selected?.suffix && <small className="labelSuffix">{selected.suffix}</small>}
        <ChevronDown size={15} />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner
          className="filterPosition"
          align="end"
          sideOffset={6}
          collisionPadding={10}
        >
          <Combobox.Popup className="filterMenu">
            <div className="search">
              <Search size={16} />
              <Combobox.Input aria-label={'Search ' + label} placeholder={'Search ' + label} />
            </div>
            <Combobox.Empty className="noOptions">No options found</Combobox.Empty>
            <Combobox.List className="filterOptions">
              {(item: Choice) => (
                <Combobox.Item value={item} key={item.value} className="filterOption">
                  {item.legend && <Portrait player={{ legend: item.legend }} size={30} />}
                  <span>
                    {item.label}
                    {item.suffix && (
                      <>
                        {' '}
                        <small className="labelSuffix">{item.suffix}</small>
                      </>
                    )}
                    {item.detail && <small>{item.detail}</small>}
                  </span>
                  <Combobox.ItemIndicator>
                    <Check size={16} />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
