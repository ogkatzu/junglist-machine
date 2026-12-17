import { useEffect, useRef, type KeyboardEvent } from 'react'
import { AREAS, GUIDE, type HelpEntry, type KeyLook } from '../help/content'
import type { HelpPlace } from '../help/place'
import { Key } from './Key'
import { Led } from './Led'

export interface HelpPanelProps {
  place: HelpPlace
  onPlace(place: HelpPlace): void
  /** SHOW ME: the entries to try in order, and where HELP was */
  onShowMe(ids: string[], from: HelpPlace): void
  onClose(): void
}

/** A key as an entry draws it: a small still cap in the panel's colours, plain label text, or a computer key. */
function Look({ k }: { k: KeyLook }) {
  if (k.look === 'text') return <span className="helptext">{k.label}</span>
  if (k.look === 'kbd') return <kbd className="helpkbd">{k.label}</kbd>
  return <span className={`helpcap ${k.look}`}>{k.label}</span>
}

function Entry({ e, showMe, onShowMe }: { e: HelpEntry; showMe: boolean; onShowMe(): void }) {
  return (
    <li className="helpentry" data-entry={e.id}>
      <span className="helpkeys">
        {e.keys.map((k, i) => (
          <Look key={i} k={k} />
        ))}
      </span>
      <p>{e.text}</p>
      {showMe ? <Key label="SHOW ME" ariaLabel={`Show me: ${e.name}`} variant="dark" className="helpshow" onPress={onShowMe} /> : <span />}
    </li>
  )
}

/** HELP over the machine: GUIDE (five steps from a break to a WAV) and CONTROLS (every control, area by area). */
export function HelpPanel({ place, onPlace, onShowMe, onClose }: HelpPanelProps) {
  const dialog = useRef<HTMLElement>(null)
  const areaList = useRef<HTMLElement>(null)
  const area = AREAS.find((a) => a.id === place.area) ?? AREAS[0]

  useEffect(() => {
    dialog.current?.focus()
    // back from SHOW ME: the entry it came from is in view again
    if (place.entry) dialog.current?.querySelector(`[data-entry="${place.entry}"]`)?.scrollIntoView?.({ block: 'nearest' })
    // only on opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onAreaKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const i = AREAS.indexOf(area) + (e.key === 'ArrowDown' ? 1 : -1)
    if (i < 0 || i >= AREAS.length) return
    onPlace({ tab: 'controls', area: AREAS[i].id })
    ;(areaList.current?.children[i] as HTMLElement | undefined)?.focus()
  }

  const tab = (t: HelpPlace['tab'], label: string) => (
    <Key label={label} variant={place.tab === t ? 'sel' : 'dark'} lamp={place.tab === t} pressed={place.tab === t} onPress={() => place.tab !== t && onPlace({ tab: t, area: area.id })} />
  )

  return (
    <div className="helpshade" data-help-exempt="">
      <section
        ref={dialog}
        className="helppanel"
        role="dialog"
        aria-modal="true"
        aria-label="Help"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
        }}
      >
        <i className="screw tl" aria-hidden="true" />
        <i className="screw tr" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
        <div className="helptop">
          <span className="helpttl">HELP</span>
          <span className="helpcode">MAN-01 / JM-01 / v{__APP_VERSION__}</span>
          <div className="helptabs">
            {tab('guide', 'GUIDE')}
            {tab('controls', 'CONTROLS')}
          </div>
          <Key label="CLOSE" variant="dark" className="helpclose" onPress={onClose} />
        </div>
        {place.tab === 'guide' ? (
          <>
            <div className="strip">FROM A BREAK TO A TUNE IN FIVE STEPS</div>
            <ol className="helpsteps recess">
              {GUIDE.map((s) => (
                <li key={s.n} className="helpstep">
                  <Led text={String(s.n)} size={28} />
                  <b className="helpsname">{s.name}</b>
                  <p>{s.text}</p>
                  <Key label="SHOW ME" ariaLabel={`Show me: ${s.name}`} className="helpshow" onPress={() => onShowMe(s.show, place)} />
                </li>
              ))}
            </ol>
          </>
        ) : (
          <div className="helpcols">
            <nav ref={areaList} className="helpareas recess" aria-label="Areas" onKeyDown={onAreaKey}>
              {AREAS.map((a) => (
                <button key={a.id} type="button" className="helparea" aria-pressed={a.id === area.id} onClick={() => onPlace({ tab: 'controls', area: a.id })}>
                  {a.title}
                </button>
              ))}
            </nav>
            <div className="helpentries recess">
              <div className="strip">{area.title}</div>
              <ul>
                {area.entries.map((e) => (
                  <Entry key={e.id} e={e} showMe={!area.noShowMe} onShowMe={() => onShowMe([e.id], { tab: 'controls', area: area.id })} />
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
