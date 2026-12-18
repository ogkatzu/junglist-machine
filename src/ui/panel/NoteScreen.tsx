import { useRef, useState } from 'react'
import { BASS_ROWS, type BassPattern } from '../../model/bass'
import { STEPS_PER_BAR } from '../../model/pattern'
import type { NoteName } from '../../model/song'

export interface NoteScreenProps {
  pattern: BassPattern
  /** which bar is shown (0-based) */
  bar: number
  /** 8 names, row 0 first */
  rowNames: NoteName[]
  /** step within the pattern */
  playingStep: number | null
  /** note index */
  selected: number | null
  onSelect(index: number | null): void
  onAdd(start: number, row: number): void
  onResize(index: number, length: number): void
  onDelete(index: number): void
  onToggleSlide(index: number): void
}

const W = 100 / STEPS_PER_BAR
const H = 100 / BASS_ROWS
/** rows top to bottom: home up first */
const ROWS_DOWN = Array.from({ length: BASS_ROWS }, (_, k) => BASS_ROWS - 1 - k)
const isHome = (row: number) => row === 0 || row === BASS_ROWS - 1
/** what a screen reader hears for a row: the top home note is "high A" */
const spoken = (names: NoteName[], row: number) => (row === BASS_ROWS - 1 ? `high ${names[row]}` : names[row])

/**
 * The bass note screen: one row per in-key note (home at the bottom and top), one column per 16th.
 * Click an empty cell to add a note, a note to select it, the selected note to delete it; drag a
 * note's right edge to hold it longer.
 */
export function NoteScreen({ pattern, bar, rowNames, playingStep, selected, onSelect, onAdd, onResize, onDelete, onToggleSlide }: NoteScreenProps) {
  const grid = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ index: number; length: number } | null>(null)
  const first = bar * STEPS_PER_BAR
  const last = first + STEPS_PER_BAR
  const shown = pattern.notes
    .map((n, i) => ({ n, i, length: drag?.index === i ? drag.length : n.length }))
    .filter(({ n, length }) => n.start < last && n.start + length > first)

  /** the step under the pointer, in the pattern */
  const stepAt = (clientX: number) => {
    const r = grid.current?.getBoundingClientRect()
    if (!r || r.width === 0) return null
    return first + Math.round(((clientX - r.left) / r.width) * STEPS_PER_BAR)
  }

  const onKey = (e: React.KeyboardEvent) => {
    const n = pattern.notes.length
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (!n) return
      const by = e.key === 'ArrowRight' ? 1 : -1
      onSelect(selected === null ? (by > 0 ? 0 : n - 1) : (selected + by + n) % n)
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) onDelete(selected)
    else if ((e.key === 's' || e.key === 'S') && selected !== null) onToggleSlide(selected)
    else if (e.key === 'Escape') onSelect(null)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const ph = playingStep !== null && playingStep >= first && playingStep < last ? playingStep - first : null

  return (
    <div className="nscreen" data-help="note-screen">
      <div className="nlabels" aria-hidden="true">
        {ROWS_DOWN.map((row) => (
          <span key={row} className={isHome(row) ? 'home' : ''}>
            {isHome(row) && <em>HOME</em>}
            {rowNames[row]}
          </span>
        ))}
      </div>
      <div ref={grid} className="ngrid" role="group" aria-label="Note screen" tabIndex={0} onKeyDown={onKey}>
        {ROWS_DOWN.map((row) =>
          Array.from({ length: STEPS_PER_BAR }, (_, c) => (
            <button
              type="button"
              key={`${row}-${c}`}
              className={['cell', c % 4 === 0 && 'beat', isHome(row) && 'homerow'].filter(Boolean).join(' ')}
              aria-label={`Step ${c + 1}, ${spoken(rowNames, row)}`}
              tabIndex={-1}
              onClick={() => onAdd(first + c, row)}
            />
          )),
        )}
        <svg className="glides" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {shown.map(({ n, i }) => {
            const prev = pattern.notes[i - 1]
            if (!n.slide || !prev || prev.start + prev.length !== n.start || n.start < first || prev.row === n.row) return null
            const x = (n.start - first) * W
            return (
              <line
                key={i}
                x1={x}
                y1={(BASS_ROWS - 1 - prev.row + 0.5) * H}
                x2={x + 0.6 * W}
                y2={(BASS_ROWS - 1 - n.row + 0.5) * H}
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>
        {shown.map(({ n, i, length }) => {
          const from = Math.max(n.start, first)
          const to = Math.min(n.start + length, last)
          const name = rowNames[n.row]
          const label = `${spoken(rowNames, n.row)}, steps ${n.start - first + 1} to ${n.start + length - first}${n.slide ? ', slide' : ''}`
          return (
            <button
              type="button"
              key={i}
              className={i === selected ? 'note sel' : 'note'}
              aria-label={label}
              aria-pressed={i === selected}
              tabIndex={-1}
              style={{
                left: `calc(${(from - first) * W}% + 2px)`,
                width: `calc(${(to - from) * W}% - 4px)`,
                top: `calc(${(BASS_ROWS - 1 - n.row) * H}% + 3px)`,
                height: `calc(${H}% - 6px)`,
              }}
              onClick={() => (i === selected ? onDelete(i) : onSelect(i))}
            >
              {name}
              {n.slide ? ' · SLIDE' : ''}
              <span
                className="grip"
                aria-hidden="true"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  e.currentTarget.setPointerCapture?.(e.pointerId)
                  setDrag({ index: i, length: n.length })
                }}
                onPointerMove={(e) => {
                  if (drag?.index !== i) return
                  const at = stepAt(e.clientX)
                  if (at !== null) setDrag({ index: i, length: Math.max(1, at - n.start) })
                }}
                onPointerUp={() => {
                  if (drag?.index === i && drag.length !== n.length) onResize(i, drag.length)
                  setDrag(null)
                }}
                onPointerCancel={() => setDrag(null)}
              />
            </button>
          )
        })}
        {ph !== null && <div className="ph" style={{ left: `${ph * W}%` }} aria-hidden="true" />}
      </div>
    </div>
  )
}
