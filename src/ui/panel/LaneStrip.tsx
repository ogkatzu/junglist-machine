import type { Lane, LaneMix } from '../../model/bass'
import { Fader } from './Fader'
import { Key } from './Key'

const noop = () => {}
const pct = (v: number) => String(Math.round(v))

/** One lane's header in ARRANGE: its name (press to work on it), MUTE, SOLO and VOLUME. */
export function LaneStrip({
  lane,
  label,
  mix,
  active,
  onMix,
  onSelect,
}: {
  lane: Lane
  label: string
  mix: LaneMix
  active: boolean
  onMix(lane: Lane, patch: Partial<LaneMix>): void
  onSelect(lane: Lane): void
}) {
  return (
    <div className={active ? 'lanestrip plate on' : 'lanestrip plate'}>
      <button type="button" className="lanename" data-help="lane-pick" aria-label={`${label} lane`} aria-pressed={active} onClick={() => onSelect(lane)}>
        <i className={active ? 'lamp lit' : 'lamp'} aria-hidden="true" />
        {label}
      </button>
      <div className="lanekeys">
        <Key help="lane-mute" under="MUTE" ariaLabel={`Mute ${label}`} lamp={mix.mute} pressed={mix.mute} onPress={() => onMix(lane, { mute: !mix.mute })} />
        <Key help="lane-solo" under="SOLO" ariaLabel={`Solo ${label}`} lamp={mix.solo} pressed={mix.solo} onPress={() => onMix(lane, { solo: !mix.solo })} />
      </div>
      <Fader
        help="lane-volume"
        label={`${label} VOLUME`}
        value={Math.round(mix.volume * 100)}
        min={0}
        max={100}
        step={1}
        display={pct}
        onChange={noop}
        onCommit={(v) => onMix(lane, { volume: v / 100 })}
      />
    </div>
  )
}
