import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SUB_808 } from '../../model/bass'
import { noteName, sortRecords, type BassRecord } from '../../model/bassLibrary'
import { Key } from './Key'

const SURE_MS = 4000

interface Line {
  id: string
  name: string
  home: string
  mode: string
}

/** SOUND: the list screen of bass sounds (808 SUB, then the samples A–Z), with UP / DOWN / LOAD / REMOVE. */
export function SoundList({
  records,
  current,
  notice,
  onPick,
  onLoad,
  onRemove,
}: {
  records: BassRecord[]
  /** the id the song shows: SUB_808 while its sample is missing */
  current: string
  /** a short line that takes the header's place */
  notice: string | null
  onPick(id: string): void
  onLoad(files: File[]): void
  onRemove(id: string): void
}) {
  const input = useRef<HTMLInputElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const [sure, setSure] = useState(false)
  const lines: Line[] = [
    { id: SUB_808, name: '808 SUB', home: '—', mode: '' },
    ...sortRecords(records).map((r) => ({ id: r.id, name: r.name, home: noteName(r.home), mode: r.last.loop ? 'LOOP' : 'ONCE' })),
  ]
  const at = lines.findIndex((l) => l.id === current)

  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), SURE_MS)
    return () => clearTimeout(t)
  }, [sure])
  // another sound lit disarms SURE? (adjusting state while rendering, not in an effect)
  const [armedFor, setArmedFor] = useState(current)
  if (armedFor !== current) {
    setArmedFor(current)
    setSure(false)
  }

  // keep the lit line in view, without scrolling anything but the list
  useLayoutEffect(() => {
    const box = screen.current
    const line = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!box || !line) return
    if (line.offsetTop < box.scrollTop) box.scrollTop = line.offsetTop
    else if (line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = line.offsetTop + line.offsetHeight - box.clientHeight
    // the lines too: a song opened before the library arrived has its lit line only once the list is in
  }, [current, records])

  /** any key but REMOVE disarms SURE? */
  const act = (f: () => void) => () => {
    setSure(false)
    f()
  }
  const pickAt = (i: number) => i >= 0 && i < lines.length && i !== at && onPick(lines[i].id)

  return (
    <div className="cart plate soundpanel">
      <div className="strip">SOUND</div>
      <div className="bezel soundbezel">
        <div className="screen soundscreen" data-help="bass-sound">
          <div className="soundhd" role="status">
            {notice ? (
              <span className="notice">{notice}</span>
            ) : (
              <>
                <span>{lines.length === 1 ? '1 SOUND' : `${lines.length} SOUNDS`}</span>
                <span>HOME · LONG NOTES</span>
              </>
            )}
          </div>
          <div className="soundlines" ref={screen} role="group" aria-label="Bass sounds">
            {lines.map((l, i) => (
              <button
                key={l.id}
                type="button"
                className={i === at ? 'sline cur' : 'sline'}
                aria-label={l.name}
                aria-pressed={i === at}
                onClick={act(() => onPick(l.id))}
              >
                <span className="n">{String(i + 1).padStart(2, '0')}</span>
                <span className="t">{l.name}</span>
                <span className="h">{l.home}</span>
                <span className="m">{l.mode}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="soundkeys">
        <div className="updownkeys" data-help="bass-updown">
          <Key label="UP" variant="dark" onPress={act(() => pickAt(at - 1))} />
          <Key label="DOWN" variant="dark" onPress={act(() => pickAt(at + 1))} />
        </div>
        <span className="spacer" />
        <Key
          label="LOAD"
          help="bass-load"
          onPress={() => {
            setSure(false)
            input.current?.click()
          }}
        />
        <Key
          label={sure ? 'SURE?' : 'REMOVE'}
          variant="dark"
          help="bass-remove"
          lamp={sure ? true : undefined}
          disabled={current === SUB_808}
          onPress={() => {
            if (!sure) return setSure(true)
            setSure(false)
            onRemove(current)
          }}
        />
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="audio/*"
        aria-label="Choose bass sound files"
        className="sr-only"
        data-help="bass-load"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onLoad(files)
        }}
      />
    </div>
  )
}
