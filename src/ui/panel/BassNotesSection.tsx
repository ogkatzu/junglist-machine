import type { BassPattern } from '../../model/bass'
import { STEPS_PER_BAR } from '../../model/pattern'
import type { NoteName } from '../../model/song'
import { Key } from './Key'
import { NoteScreen } from './NoteScreen'

/** The BASS screen's bottom: START/STOP, the note screen, SELECTED NOTE keys and the BAR keys. */
export function BassNotesSection({
  pattern,
  bar,
  rowNames,
  playingStep,
  selected,
  isPlaying,
  onSelect,
  onAdd,
  onResize,
  onDelete,
  onToggleSlide,
  onBar,
  onPlay,
  onStop,
}: {
  pattern: BassPattern
  bar: number
  rowNames: NoteName[]
  playingStep: number | null
  selected: number | null
  isPlaying: boolean
  onSelect(i: number | null): void
  onAdd(start: number, row: number): void
  onResize(i: number, length: number): void
  onDelete(i: number): void
  onToggleSlide(i: number): void
  onBar(b: number): void
  onPlay(): void
  onStop(): void
}) {
  const note = selected !== null ? pattern.notes[selected] : undefined
  return (
    <section className="rowC">
      <div className="transport">
        <Key help="play" label="START" under="PLAY" ariaLabel="Play" variant="go" big pressed={isPlaying} onPress={onPlay} />
        <Key help="stop" label="STOP" under="STOP" ariaLabel="Stop" big onPress={onStop} />
      </div>
      <div className="seq plate bassseq">
        <NoteScreen
          pattern={pattern}
          bar={bar}
          rowNames={rowNames}
          playingStep={playingStep}
          selected={selected}
          onSelect={onSelect}
          onAdd={onAdd}
          onResize={onResize}
          onDelete={onDelete}
          onToggleSlide={onToggleSlide}
        />
        <div className="stepnums" aria-hidden="true">
          <span />
          {Array.from({ length: STEPS_PER_BAR }, (_, k) => (
            <span key={k}>{k + 1}</span>
          ))}
        </div>
        <div className="ntools">
          <span className="lab">SELECTED NOTE</span>
          <Key help="note-slide" under="SLIDE" ariaLabel="SLIDE" lamp={note?.slide ?? false} pressed={note?.slide ?? false} disabled={!note} onPress={() => selected !== null && onToggleSlide(selected)} />
          <Key help="note-delete" label="DELETE" variant="dark" disabled={!note} onPress={() => selected !== null && onDelete(selected)} />
          <span className="spacer" />
          {pattern.bars > 1 && (
            <div className="barsel-inline" data-help="bar-keys">
              <span className="lab">BAR</span>
              {Array.from({ length: pattern.bars }, (_, b) => (
                <Key key={b} under={String(b + 1)} ariaLabel={`Bar ${b + 1}`} lamp={b === bar} pressed={b === bar} onPress={() => onBar(b)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
