import { SUB_808, type BassSound, type BassValues } from '../../model/bass'
import type { BassRecord } from '../../model/bassLibrary'
import type { SongAction } from '../../state/songReducer'
import { Fader } from './Fader'
import { Key } from './Key'
import { SoundList } from './SoundList'
import { TunePanel } from './TunePanel'

const noop = () => {}
const pct = (v: number) => String(Math.round(v))

function VoiceFader({ help, label, value, low, high, disabled, onCommit }: { help: string; label: string; value: number; low: string; high: string; disabled?: boolean; onCommit(v: number): void }) {
  return (
    <div className={disabled ? 'bfader off' : 'bfader'}>
      <Fader help={help} label={label} value={Math.round(value * 100)} min={0} max={100} step={1} display={pct} onChange={noop} onCommit={onCommit} disabled={disabled} />
      <div className="endlab" aria-hidden="true">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

export interface BassSectionProps {
  /** what the faders show and the list lights: 808 SUB while the song's sample is missing */
  sound: BassSound
  records: BassRecord[]
  notice: string | null
  tuning: boolean
  /** fader, RESET and ONCE / LOOP edits */
  dispatch(a: SongAction): void
  onHear(): void
  onPick(id: string): void
  onLoad(files: File[]): void
  onRemove(id: string): void
  onTune(): void
  onNote(semitones: 1 | -1): void
  onFine(steps: 1 | -1): void
  /** any press on the row (clears the list's notice line) */
  onAnyPress?(): void
}

/** The BASS screen's top row: the SOUND list, the BASS VOICE faders, and TUNE. */
export function BassSection(p: BassSectionProps) {
  const { sound, dispatch } = p
  const set = (patch: Partial<BassValues>) => dispatch({ type: 'setBassSound', patch })
  const record = p.records.find((r) => r.id === sound.id) ?? null
  const is808 = sound.id === SUB_808
  const name = is808 ? '808 SUB' : record?.name
  return (
    <section className="rowA bass" onClickCapture={p.onAnyPress}>
      <SoundList records={p.records} current={sound.id} notice={p.notice} onPick={p.onPick} onLoad={p.onLoad} onRemove={p.onRemove} />
      <div className="slice plate">
        <div className="strip">{name ? `BASS VOICE · ${name}` : 'BASS VOICE'}</div>
        <div className="faders recess bfaders">
          <VoiceFader help="bass-grit" label="GRIT" value={sound.grit} low="CLEAN" high="DIRTY" onCommit={(v) => set({ grit: v / 100 })} />
          <VoiceFader help="bass-filter" label="FILTER" value={sound.filter} low="DARK" high="BRIGHT" disabled={is808} onCommit={(v) => set({ filter: v / 100 })} />
          <VoiceFader help="bass-tail" label="TAIL" value={sound.tail} low="SHORT" high="LONG" onCommit={(v) => set({ tail: v / 100 })} />
          <VoiceFader help="bass-glide" label="GLIDE" value={sound.glide} low="QUICK" high="SLOW" onCommit={(v) => set({ glide: v / 100 })} />
          <div className="bsidekeys">
            <Key help="bass-hear" label="HEAR" variant="go" onPress={p.onHear} />
            <Key help="bass-reset" label="RESET" variant="dark" onPress={() => dispatch({ type: 'resetBassSound' })} />
            <div className="longnotes" data-help="bass-longnotes">
              <span className="tiny">LONG NOTES</span>
              <div className="row">
                {([false, true] as const).map((loop) => {
                  const on = !is808 && sound.loop === loop
                  return (
                    <Key
                      key={String(loop)}
                      label={loop ? 'LOOP' : 'ONCE'}
                      variant={is808 ? 'dark' : on ? 'sel' : 'sand'}
                      lamp={on}
                      pressed={on}
                      disabled={is808}
                      onPress={() => !on && set({ loop })}
                    />
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
      <TunePanel record={is808 ? null : record} tuning={p.tuning} onTune={p.onTune} onNote={p.onNote} onFine={p.onFine} />
    </section>
  )
}
