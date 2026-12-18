import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { ARRANGE_BARS, nextSection, type Arrangement, type SectionName, type Slot } from '../../model/arrangement'
import type { Pattern, PatternId } from '../../model/pattern'
import type { BassPattern, Lane, LaneMix } from '../../model/bass'
import { Key } from './Key'
import { LaneStrip } from './LaneStrip'

const ROW = 32
const ROWS = ARRANGE_BARS / ROW

export interface ArrangeSectionProps {
  arrangement: Arrangement
  patterns: Record<PatternId, Pattern>
  /** the lit PATTERN key: what a press on the BREAK row paints */
  current: PatternId
  bassPatterns: Record<PatternId, BassPattern>
  /** what a press on the BASS row paints */
  bassCurrent: PatternId
  mix: Record<Lane, LaneMix>
  /** the lane PATTERN and BARS act on */
  lane: Lane
  onLane(lane: Lane): void
  onMix(lane: Lane, patch: Partial<LaneMix>): void
  playingBar: number | null
  isPlaying: boolean
  /** a plain-words line under the strip, or null */
  help: string | null
  onPaint(lane: Lane, from: number, to: number): void
  onClear(lane: Lane, from: number, to: number): void
  onSection(bar: number, name: SectionName | null): void
  /** end exclusive */
  onLoop(start: number, end: number): void
  onToggleLoop(): void
  onPlay(): void
  onStop(): void
}

/** What a slot plays, as it reads on the panel: A, or A2 for the 2nd bar of a longer pattern. */
function slotLabel(slot: Slot, patterns: Record<PatternId, { bars: Pattern['bars'] }>): string {
  const bars = patterns[slot.pattern].bars
  return bars === 1 ? slot.pattern : `${slot.pattern}${(slot.bar % bars) + 1}`
}

type Drag = { kind: 'paint' | 'clear' | 'loop'; from: number; to: number; lane: Lane }

const LANE_ROWS: { lane: Lane; label: string; name: string }[] = [
  { lane: 'break', label: 'BREAK', name: 'Bar' },
  { lane: 'bass', label: 'BASS', name: 'Bass bar' },
]

const releaseCapture = (e: PointerEvent<HTMLElement>) => {
  // touch captures to the first element; let the pointer move over the other cells instead
  try {
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  } catch {
    // no capture to release
  }
}

/**
 * The song, bar by bar: 4 lines of 32 bars, each a BREAK row over a BASS row, sharing the section labels
 * and loop bracket above them. Each lane has MUTE, SOLO and VOLUME at the left.
 */
export function ArrangeSection(p: ArrangeSectionProps) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const { sections, loop } = p.arrangement
  const rowOf = (lane: Lane) => (lane === 'bass' ? p.arrangement.bass : p.arrangement.slots)
  const currentOf = (lane: Lane) => (lane === 'bass' ? p.bassCurrent : p.current)
  const props = useRef(p)
  useEffect(() => {
    props.current = p
  })

  const update = (d: Drag | null) => {
    dragRef.current = d
    setDrag(d)
  }

  useEffect(() => {
    const up = () => {
      const d = dragRef.current
      if (!d) return
      update(null)
      const lo = Math.min(d.from, d.to)
      const hi = Math.max(d.from, d.to)
      if (d.kind === 'paint') props.current.onPaint(d.lane, lo, hi)
      else if (d.kind === 'clear') props.current.onClear(d.lane, lo, hi)
      else props.current.onLoop(lo, hi + 1)
    }
    const cancel = () => update(null)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  const slotKind = (bar: number, lane: Lane): Drag['kind'] => (rowOf(lane)[bar]?.pattern === currentOf(lane) ? 'clear' : 'paint')
  /** a drag carries on over its own row (or the loop row) only */
  const over = (bar: number, e: PointerEvent<HTMLElement>, lane: Lane | 'loop') => {
    const d = dragRef.current
    if (!d) return
    // no button held: the release happened outside the window, so this drag is over
    if (e.buttons === 0) return update(null)
    if ((lane === 'loop') !== (d.kind === 'loop') || (lane !== 'loop' && lane !== d.lane)) return
    update({ ...d, to: bar })
  }
  const inDrag = (bar: number, kind: Lane | 'loop') =>
    !!drag &&
    (kind === 'loop') === (drag.kind === 'loop') &&
    (kind === 'loop' || kind === drag.lane) &&
    bar >= Math.min(drag.from, drag.to) &&
    bar <= Math.max(drag.from, drag.to)

  const startSlot = (bar: number, lane: Lane, e: PointerEvent<HTMLElement>) => {
    releaseCapture(e)
    if (lane !== p.lane) p.onLane(lane)
    update({ kind: slotKind(bar, lane), from: bar, to: bar, lane })
  }

  /** keyboard presses (Enter/Space) arrive as clicks with no pointer behind them */
  const keyPress = (bar: number, lane: Lane) => (e: MouseEvent) => {
    if (e.detail !== 0) return
    if (lane !== p.lane) p.onLane(lane)
    if (slotKind(bar, lane) === 'clear') p.onClear(lane, bar, bar)
    else p.onPaint(lane, bar, bar)
  }

  const sectionAt = (bar: number) => sections.find((s) => s.bar === bar)?.name ?? null
  /** a section runs from its bar until the next one */
  const inSection = (bar: number) => sections.some((s) => s.bar <= bar)
  const loopIn = (bar: number) => !!loop && bar >= loop.start && bar < loop.end

  return (
    <section className="rowC">
      <div className="transport">
        <Key help="play" label="START" under="PLAY" ariaLabel="Play" variant="go" big pressed={p.isPlaying} onPress={p.onPlay} />
        <Key help="stop" label="STOP" under="STOP" ariaLabel="Stop" big onPress={p.onStop} />
        <Key help="loop" label="LOOP" variant="dark" lamp={!!loop?.on} pressed={!!loop?.on} disabled={!loop} title={loop ? undefined : 'Drag along the bracket row to set a loop'} onPress={p.onToggleLoop} />
      </div>
      <div className="arrange plate">
        <div className="arrbody">
        <div className="lanes">
          {LANE_ROWS.map(({ lane, label }) => (
            <LaneStrip key={lane} lane={lane} label={label} mix={p.mix[lane]} active={p.lane === lane} onMix={p.onMix} onSelect={p.onLane} />
          ))}
        </div>
        <div className="astrip recess">
          {Array.from({ length: ROWS }, (_, r) => (
            <div className="arow" key={r}>
              <span className="anum">{r * ROW + 1}</span>
              <div className="acells">
                <div className="asec" data-help="sections">
                  {Array.from({ length: ROW }, (_, k) => {
                    const bar = r * ROW + k
                    const name = sectionAt(bar)
                    return (
                      <button
                        type="button"
                        key={bar}
                        tabIndex={-1}
                        className={['ascell', name ? 'start' : '', inSection(bar) ? 'run' : ''].filter(Boolean).join(' ')}
                        aria-label={`Section at bar ${bar + 1}: ${name ? name.toUpperCase() : 'none'}`}
                        onClick={() => p.onSection(bar, nextSection(name))}
                      >
                        {name && <span>{name.toUpperCase()}</span>}
                      </button>
                    )
                  })}
                </div>
                <div className="aloop" data-help="loop-row" aria-label={`Loop range, bars ${r * ROW + 1}–${(r + 1) * ROW}`}>
                  {Array.from({ length: ROW }, (_, k) => {
                    const bar = r * ROW + k
                    const cls = [
                      'alcell',
                      loopIn(bar) ? 'in' : '',
                      loop && bar === loop.start ? 'first' : '',
                      loop && bar === loop.end - 1 ? 'last' : '',
                      loop?.on ? 'lit' : '',
                      inDrag(bar, 'loop') ? 'pre' : '',
                    ]
                    return (
                      <span
                        key={bar}
                        data-bar={bar}
                        className={cls.filter(Boolean).join(' ')}
                        onPointerDown={(e) => {
                          releaseCapture(e)
                          update({ kind: 'loop', from: bar, to: bar, lane: p.lane })
                        }}
                        onPointerOver={(e) => over(bar, e, 'loop')}
                      />
                    )
                  })}
                </div>
                {LANE_ROWS.map(({ lane, name }) => (
                  <div key={lane} className={`aslots ${lane}`} data-help={lane === 'break' ? 'arrange-bars' : 'arrange-bass'}>
                    {Array.from({ length: ROW }, (_, k) => {
                      const bar = r * ROW + k
                      const s = rowOf(lane)[bar]
                      const label = s ? slotLabel(s, lane === 'bass' ? p.bassPatterns : p.patterns) : null
                      const cls = [
                        'aslot',
                        s ? `pat${s.pattern}` : '',
                        k % 8 === 0 && k ? 'b8' : '',
                        bar === p.playingBar ? 'on' : '',
                        inDrag(bar, lane) ? `pre ${drag!.kind}` : '',
                      ]
                      return (
                        <button
                          type="button"
                          key={bar}
                          className={cls.filter(Boolean).join(' ')}
                          aria-label={`${name} ${bar + 1}: ${label ?? 'empty'}`}
                          onPointerDown={(e) => startSlot(bar, lane, e)}
                          onPointerOver={(e) => over(bar, e, lane)}
                          onClick={keyPress(bar, lane)}
                        >
                          <i className="lamp" aria-hidden="true" />
                          <span className="cap">{label}</span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        </div>
        <p className="help arrhelp" role="status">
          {p.help ?? ''}
        </p>
      </div>
    </section>
  )
}
