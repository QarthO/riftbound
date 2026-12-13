import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { draftGroups, draftPicks } from '../draft'
import { legendArt, legendName, legendTitle } from '../legends'
import { normalizeSearch } from '../presentation'
import { SearchBox } from './shared'
import './draft.css'

export function DraftBoard() {
  const [query, setQuery] = useState('')
  const [index, select] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const pick = draftPicks[index]
  const term = normalizeSearch(query)
  const groups = draftGroups
    .map(({ items, ...group }) => ({
      ...group,
      items: items.filter(({ rank, code, player }) =>
        /^#?\d+$/.test(term)
          ? rank === Number(term.replace('#', ''))
          : normalizeSearch(legendTitle(code) + ' ' + player).includes(term),
      ),
    }))
    .filter((group) => group.items.length)

  return (
    <>
      <p className="raceNote">
        Europe’s top 58 finishers each chose one overnumbered foil plated Legend, starting with the
        champion. Select a pick to see who drafted it.
      </p>
      <div className="draftTools">
        <SearchBox label="Legend, player or pick #" value={query} set={setQuery} />
        <a
          className="prizeLink"
          href="/api/card?prizes=draft&download=png"
          download="riftline-eu-draft.png"
          aria-label="Download full draft as PNG"
        >
          <Download size={16} /> Save PNG
        </a>
      </div>
      {groups.length === 0 && (
        <p role="status" className="empty">
          No picks match your search.
        </p>
      )}
      {groups.map(({ color, range, items }) => (
        <section
          className="draftTier"
          key={range}
          aria-label={'Picks ' + range}
          style={{ '--tier': color } as React.CSSProperties}
        >
          <h3>
            <span>Picks</span>
            {range}
          </h3>
          {items.map(({ code, rank, player }) => {
            const label = '#' + rank + ' ' + legendTitle(code) + ' · ' + player
            return (
              <button
                key={code}
                aria-label={label}
                title={label}
                aria-haspopup="dialog"
                onClick={() => {
                  select(rank - 1)
                  dialog.current?.showModal()
                }}
              >
                <img src={legendArt(code)} alt="" width={96} height={96} />
                <span>{rank}</span>
                <b>{legendName(code)}</b>
              </button>
            )
          })}
        </section>
      ))}
      <dialog
        ref={dialog}
        className="draftDetail"
        aria-label="European draft pick"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
      >
        <div>
          <div className="dialogHead">
            <span>
              European draft · Pick {pick.rank} of {draftPicks.length}
            </span>
            <button className="icon" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={20} />
            </button>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <img src={legendArt(pick.code)} alt="" width="144" height="144" />
            <h3>{legendTitle(pick.code)}</h3>
            <p>
              Drafted by <strong>{pick.player}</strong>
            </p>
          </div>
          <div className="draftSteps">
            <button disabled={!index} onClick={() => select(index - 1)}>
              <ChevronLeft size={16} /> Previous pick
            </button>
            <button disabled={index === draftPicks.length - 1} onClick={() => select(index + 1)}>
              Next pick <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
