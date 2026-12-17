import type { Slice } from '../../model/breakInfo'
import { STEPS_PER_BAR, type Pattern, type Step } from '../../model/pattern'
import { Key } from './Key'
import { KIND_WORD, two } from './labels'
import { Picto } from './Picto'

const LEGEND = [
  ['k', 'KICK'],
  ['s', 'SNARE'],
  ['h', 'HAT'],
  ['g', 'GHOST'],
  ['c', 'CRASH'],
] as const

const tweakTag = (st: Step) => (st.reverse ? 'REV' : st.pitch !== 0 ? (st.pitch > 0 ? `+${st.pitch}` : String(st.pitch)) : null)
const rollTag = (st: Step) => ((st.roll ?? 1) > 1 ? `×${st.roll}` : null)

/** Start/stop, the overview lane, 16 step keys for the bar in view, beat brackets and bar keys. */
export function StepSection({
  pattern,
  slices,
  selected,
  playing,
  viewBar,
  hasBreak,
  isPlaying,
  onSelect,
  onViewBar,
  onPlay,
  onStop,
}: {
  pattern: Pattern
  slices: Slice[]
  selected: number | null
  playing: number | null
  viewBar: number
  hasBreak: boolean
  isPlaying: boolean
  onSelect(i: number): void
  onViewBar(b: number): void
  onPlay(): void
  onStop(): void
}) {
  const bar = Math.min(viewBar, pattern.bars - 1)
  const first = bar * STEPS_PER_BAR
  const kindOf = (st: Step) => (st.slice !== null ? slices[st.slice]?.kind : undefined)

  return (
    <section className="rowC">
      <div className="transport">
        <Key help="play" label="START" under="PLAY" ariaLabel="Play" variant="go" big pressed={isPlaying} onPress={onPlay} />
        <Key help="stop" label="STOP" under="STOP" ariaLabel="Stop" big onPress={onStop} />
        <div className="legend" aria-hidden="true">
          {LEGEND.map(([k, word]) => (
            <span key={k}>
              <Picto kind={k} size={11} />
              {word}
            </span>
          ))}
        </div>
      </div>
      <div className="seq plate">
        <div className="lane recess" data-help="bar-rows">
          {Array.from({ length: pattern.bars }, (_, b) => (
            <button type="button" key={b} className={b === bar ? 'lrow cur' : 'lrow'} aria-label={`Show bar ${b + 1}`} onClick={() => onViewBar(b)}>
              <b>{b + 1}</b>
              {pattern.steps.slice(b * STEPS_PER_BAR, (b + 1) * STEPS_PER_BAR).map((st, k) => {
                const i = b * STEPS_PER_BAR + k
                const kind = kindOf(st)
                const cls = i === playing ? 'on' : st.muted ? 'mute' : ''
                return <span key={k} className={cls}>{kind ? <Picto kind={kind} size={9} /> : <i className="dot" />}</span>
              })}
            </button>
          ))}
        </div>
        <div className="steps" data-help="step-keys">
          {pattern.steps.slice(first, first + STEPS_PER_BAR).map((st, k) => {
            const i = first + k
            const kind = kindOf(st)
            const tag = tweakTag(st)
            const roll = rollTag(st)
            const cls = ['step', i === selected && 'sel', st.muted && 'mute'].filter(Boolean).join(' ')
            const what = st.slice === null || !kind ? 'empty' : `slice ${two(st.slice + 1)}, ${KIND_WORD[kind].toLowerCase()}${st.muted ? ', muted' : ''}`
            return (
              <div key={k} className={cls}>
                <i className={i === playing ? 'lamp lit' : 'lamp'} aria-hidden="true" />
                <div className="tagd" aria-hidden="true">
                  {kind && <Picto kind={kind} size={12} />}
                  <b>{st.slice === null || !hasBreak ? '--' : two(st.slice + 1)}</b>
                  {hasBreak && (tag || roll) && (
                    <span className="tags">
                      {tag && <em>{tag}</em>}
                      {roll && <em>{roll}</em>}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="key"
                  aria-label={`Step ${k + 1}: ${what}`}
                  aria-pressed={i === selected}
                  disabled={!hasBreak}
                  onClick={() => onSelect(i)}
                >
                  <span className="cap" />
                </button>
                <span className="sn">{k + 1}</span>
              </div>
            )
          })}
        </div>
        <div className="beats" aria-hidden="true">
          {[1, 2, 3, 4].map((b) => (
            <div key={b} className="strip">
              BEAT {b}
            </div>
          ))}
        </div>
        <div className="barsel" data-help="bar-keys">
          <span className="lab">BAR</span>
          {Array.from({ length: pattern.bars }, (_, b) => (
            <Key key={b} under={String(b + 1)} ariaLabel={`Bar ${b + 1}`} lamp={b === bar} pressed={b === bar} onPress={() => onViewBar(b)} />
          ))}
        </div>
      </div>
    </section>
  )
}
