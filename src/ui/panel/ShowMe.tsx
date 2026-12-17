import { useEffect, useLayoutEffect, useState } from 'react'
import type { HelpEntry } from '../help/content'
import { findTarget, targetId } from '../help/target'
import { Key } from './Key'

/** how long the red frame blinks around the control */
const BLINK_MS = 1600

/** SHOW ME's strip along the bottom of the machine, and the blinking frame around the control it explains. */
export function ShowMe({ entry, onBack, onDone }: { entry: HelpEntry; onBack(): void; onDone(): void }) {
  const [found, setFound] = useState(true)

  useLayoutEffect(() => {
    const el = findTarget(document, targetId(entry))
    // the panel is the outside world here: the control may only exist once the view switch has landed
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFound(el !== null)
    if (!el) return
    el.classList.add('showme')
    const t = setTimeout(() => el.classList.remove('showme'), BLINK_MS)
    return () => {
      clearTimeout(t)
      el.classList.remove('showme')
    }
  }, [entry])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone])

  const note = entry.view === 'projects' ? 'PRESS THE PROJECT NAME TO OPEN PROJECTS.' : !found ? entry.absent : undefined
  return (
    <div className="showmestrip" role="status" aria-label="Show me" data-help-exempt="">
      <b className="showmename">{entry.name}</b>
      <p className="showmetext">
        {entry.text}
        {note && <span className="showmenote">{note}</span>}
      </p>
      <Key label="BACK TO HELP" onPress={onBack} />
      <Key label="OK" variant="dark" onPress={onDone} />
    </div>
  )
}
