import type { Slice } from '../../model/breakInfo'
import type { Roll, Step } from '../../model/pattern'
import { Fader } from './Fader'
import { Key } from './Key'
import { KIND_WORD, stepName } from './labels'
import { Picto } from './Picto'

const two = (n: number) => String(n).padStart(2, '0')
const signed = (v: number) => (v > 0 ? `+${v}` : String(v))
const percent = (v: number) => String(Math.round(v))
const noop = () => {}
const nextRoll = (r: Roll): Roll => ((r % 4) + 1) as Roll

/** Tweaks for the selected step: pitch, volume, length, backwards, roll, hear, reset. */
export function SlicePanel({
  step,
  stepIndex,
  slice,
  sliceIndex,
  onPatch,
  onHear,
  onReset,
}: {
  step: Step | null
  stepIndex: number | null
  slice: Slice | null
  sliceIndex: number | null
  onPatch(patch: Partial<Step>): void
  onHear(): void
  onReset(): void
}) {
  const off = step === null || stepIndex === null
  const roll = step?.roll ?? 1
  const title = off
    ? 'PICK A STEP'
    : slice && sliceIndex !== null
      ? `${stepName(stepIndex)} · SLICE ${two(sliceIndex + 1)} · ${KIND_WORD[slice.kind]}`
      : `${stepName(stepIndex)} · EMPTY`
  return (
    <div className="slice plate">
      <div className="strip">SLICE</div>
      <div className="slicehead">
        <span className="tagbig">
          {slice && !off && <Picto kind={slice.kind} size={16} />}
          {title}
        </span>
      </div>
      <p className="help">Higher plays faster too. That&apos;s the classic jungle sound.</p>
      <div className="faders recess">
        <Fader help="pitch" label="PITCH" value={step?.pitch ?? 0} min={-12} max={12} step={1} display={signed} onChange={noop} onCommit={(v) => onPatch({ pitch: v })} disabled={off} />
        <Fader help="volume" label="VOLUME" value={Math.round((step?.volume ?? 0.9) * 100)} min={0} max={100} step={1} display={percent} onChange={noop} onCommit={(v) => onPatch({ volume: v / 100 })} disabled={off} />
        <Fader help="length" label="LENGTH" value={Math.round((step?.length ?? 1) * 100)} min={10} max={100} step={1} display={percent} onChange={noop} onCommit={(v) => onPatch({ length: v / 100 })} disabled={off} />
        <div className="sidekeys">
          <Key help="backwards" under="BACKWARDS" ariaLabel="BACKWARDS" lamp={step?.reverse ?? false} pressed={step?.reverse ?? false} disabled={off} onPress={() => onPatch({ reverse: !step?.reverse })} />
          <Key help="roll" under={`ROLL ×${roll}`} ariaLabel="ROLL" lamp={roll > 1} pressed={roll > 1} disabled={off} onPress={() => onPatch({ roll: nextRoll(roll) })} />
          <Key help="hear" label="HEAR" variant="go" disabled={off || !slice} onPress={onHear} />
          <Key help="reset" under="RESET" ariaLabel="RESET" variant="dark" disabled={off} onPress={onReset} />
        </div>
      </div>
    </div>
  )
}
