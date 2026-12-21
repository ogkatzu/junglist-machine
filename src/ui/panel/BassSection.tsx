import type { BassSound } from '../../model/bass'
import { BASS_SOUND_IDS, BASS_SOUNDS } from '../../model/bassPresets'
import type { SongAction } from '../../state/songReducer'
import { Fader } from './Fader'
import { Key } from './Key'

const noop = () => {}
const pct = (v: number) => String(Math.round(v))

function VoiceFader({ help, label, value, low, high, onCommit }: { help: string; label: string; value: number; low: string; high: string; onCommit(v: number): void }) {
  return (
    <div className="bfader">
      <Fader help={help} label={label} value={Math.round(value * 100)} min={0} max={100} step={1} display={pct} onChange={noop} onCommit={onCommit} />
      <div className="endlab" aria-hidden="true">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

/** The BASS screen's top row: SOUND, the BASS VOICE faders (GRIT, TAIL, GLIDE), and the KEY readout. */
export function BassSection({ sound, keyLabel, dispatch, onHear }: { sound: BassSound; keyLabel: string; dispatch(a: SongAction): void; onHear(): void }) {
  const set = (patch: Partial<Pick<BassSound, 'grit' | 'tail' | 'glide'>>) => dispatch({ type: 'setBassSound', patch })
  return (
    <section className="rowA bass">
      <div className="cart plate">
        <div className="strip">SOUND</div>
        <div className="presets recess" role="group" aria-label="Bass sound" data-help="bass-sound">
          {BASS_SOUND_IDS.map((id) => (
            <Key
              key={id}
              label={BASS_SOUNDS[id].label}
              lamp={sound.preset === id}
              variant={sound.preset === id ? 'sel' : 'sand'}
              pressed={sound.preset === id}
              onPress={() => dispatch({ type: 'bassSound', id })}
            />
          ))}
        </div>
      </div>
      <div className="slice plate">
        <div className="strip">BASS VOICE</div>
        <div className="faders recess bfaders">
          <VoiceFader help="bass-grit" label="GRIT" value={sound.grit} low="CLEAN" high="DIRTY" onCommit={(v) => set({ grit: v / 100 })} />
          <VoiceFader help="bass-tail" label="TAIL" value={sound.tail} low="SHORT" high="LONG" onCommit={(v) => set({ tail: v / 100 })} />
          <VoiceFader help="bass-glide" label="GLIDE" value={sound.glide} low="QUICK" high="SLOW" onCommit={(v) => set({ glide: v / 100 })} />
          <div className="sidekeys">
            <Key help="bass-hear" label="HEAR" variant="go" onPress={onHear} />
            <Key help="bass-reset" under="RESET" ariaLabel="RESET" variant="dark" onPress={() => dispatch({ type: 'bassSound', id: sound.preset })} />
          </div>
        </div>
      </div>
      <div className="window plate">
        <div className="strip">KEY</div>
        <div className="bezel keybezel">
          <div className="screen keybox" data-help="bass-key">
            <span className="bigword">{keyLabel}</span>
            <span className="small">
              EVERY NOTE YOU CAN PLACE
              <br />
              FITS THIS KEY.
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
