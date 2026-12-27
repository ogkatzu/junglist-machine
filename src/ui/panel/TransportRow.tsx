import type { ReactNode } from 'react'
import type { PatternBars, PatternId } from '../../model/pattern'
import type { SongAction } from '../../state/songReducer'
import { Key } from './Key'
import { Led } from './Led'

const PATTERNS: PatternId[] = ['A', 'B', 'C']
const BARS: PatternBars[] = [1, 2, 4]

/** Tempo and swing LEDs, pattern and bar keys, Vary and Undo, then whatever follows (the grooves), and on BASS the KEY. */
export function TransportRow({
  tempo,
  swing,
  current,
  bars,
  canUndo,
  canRedo,
  dispatch,
  vary = true,
  keyLabel,
  children,
}: {
  tempo: number
  swing: number
  current: PatternId
  bars: PatternBars
  canUndo: boolean
  canRedo: boolean
  dispatch(a: SongAction): void
  /** VARY re-edits the break pattern: hidden where PATTERN and BARS act on another lane */
  vary?: boolean
  /** the song's key (e.g. A MINOR): its readout closes the row on the BASS screen */
  keyLabel?: string
  children?: ReactNode
}) {
  const pct = Math.round(swing * 100)
  return (
    <section className="rowB">
      <div className="grp">
        <div className="sect">TEMPO</div>
        <div className="tempo" role="group" aria-label="Tempo" data-help="tempo">
          <div className="ledbox">
            <Led text={tempo.toFixed(1)} size={40} />
          </div>
          <div className="updown">
            <Key label="UP" ariaLabel="Tempo up" variant="dark" onPress={() => dispatch({ type: 'setTempo', bpm: Math.round(tempo) + 1 })} />
            <Key label="DOWN" ariaLabel="Tempo down" variant="dark" onPress={() => dispatch({ type: 'setTempo', bpm: Math.round(tempo) - 1 })} />
          </div>
        </div>
      </div>
      <div className="grp">
        <div className="sect">SWING</div>
        <div className="tempo" role="group" aria-label="Swing" data-help="swing">
          <div className="ledbox">
            <Led text={String(pct)} size={40} />
          </div>
          <div className="updown">
            <Key label="UP" ariaLabel="Swing up" variant="dark" onPress={() => dispatch({ type: 'setSwing', swing: (pct + 1) / 100 })} />
            <Key label="DOWN" ariaLabel="Swing down" variant="dark" onPress={() => dispatch({ type: 'setSwing', swing: (pct - 1) / 100 })} />
          </div>
        </div>
      </div>
      <div className="grp">
        <div className="sect">PATTERN</div>
        <div className="keys" data-help="pattern">
          {PATTERNS.map((p) => (
            <Key key={p} under={p} ariaLabel={`Pattern ${p}`} lamp={current === p} pressed={current === p} onPress={() => dispatch({ type: 'setPattern', id: p })} />
          ))}
        </div>
      </div>
      <div className="grp">
        <div className="sect">BARS</div>
        <div className="keys">
          <div className="barkeys" data-help="bars">
          {BARS.map((b) => (
            <Key key={b} under={String(b)} ariaLabel={b === 1 ? '1 bar' : `${b} bars`} lamp={bars === b} pressed={bars === b} onPress={() => dispatch({ type: 'setBars', bars: b })} />
          ))}
          </div>
          {vary && <Key label="VARY" variant="go" help="vary" title="A fresh jungle re-edit of this pattern" onPress={() => dispatch({ type: 'vary', seed: Date.now() })} />}
          <div className="histkeys" data-help="undo-redo">
            <Key label="UNDO" variant="dark" disabled={!canUndo} onPress={() => dispatch({ type: 'undo' })} />
            <Key label="REDO" variant="dark" disabled={!canRedo} onPress={() => dispatch({ type: 'redo' })} />
          </div>
        </div>
      </div>
      {children}
      {keyLabel && (
        <div className="grp keygrp">
          <div className="sect">KEY</div>
          <div className="bezel keybezel">
            <div className="screen keyread" data-help="bass-key">
              <b>{keyLabel}</b>
              <span>EVERY NOTE FITS THIS KEY</span>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
