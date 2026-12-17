import { useEffect, useLayoutEffect, useState } from 'react'
import type { HelpEntry } from '../help/content'
import { allResting, findTargets, targetId } from '../help/target'
import { Key } from './Key'

/** how long the red frame blinks around the control */
const BLINK_MS = 1600

/** whether the control is in the lower 40% of the machine, where the strip normally sits */
function sitsLow(el: HTMLElement): boolean {
  const app = el.closest('.app')?.getBoundingClientRect()
  if (!app || app.height === 0) return false
  return el.getBoundingClientRect().bottom > app.top + app.height * 0.6
}

/** SHOW ME's strip along the bottom of the machine, and the blinking frame around the control it explains. */
export function ShowMe({ entry, onBack, onDone }: { entry: HelpEntry; onBack(): void; onDone(): void }) {
  const [found, setFound] = useState(true)
  // the strip moves to the top when the control sits low, so it never covers what it explains
  const [top, setTop] = useState(false)

  useLayoutEffect(() => {
    const els = findTargets(document, targetId(entry))
    // the panel is the outside world here: the control may only exist once the view switch has landed.
    // A control that is there but resting (no break yet) counts as not ready, so the strip says why.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFound(els.length > 0 && !allResting(els))
    if (els.length === 0) return
    setTop(sitsLow(els[0]))
    for (const el of els) el.classList.add('showme')
    const t = setTimeout(() => els.forEach((el) => el.classList.remove('showme')), BLINK_MS)
    return () => {
      clearTimeout(t)
      els.forEach((el) => el.classList.remove('showme'))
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
    <div className={top ? 'showmestrip top' : 'showmestrip'} role="status" aria-label="Show me" data-help-exempt="">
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
