import { noteName, type BassRecord } from '../../model/bassLibrary'
import { Key } from './Key'

/** −20, 0, +20 */
const fineText = (fine: number) => (fine < 0 ? `−${-fine}` : fine > 0 ? `+${fine}` : '0')

/** TUNE: the lit sample's home note, tuned by ear against a hum on A. Dark on 808 SUB. */
export function TunePanel({
  record,
  tuning,
  onTune,
  onNote,
  onFine,
}: {
  /** null: 808 SUB */
  record: BassRecord | null
  tuning: boolean
  onTune(): void
  onNote(semitones: 1 | -1): void
  onFine(steps: 1 | -1): void
}) {
  const off = record === null
  return (
    <div className="window plate tunepanel">
      <div className="strip">TUNE</div>
      <div className="bezel tunebezel">
        <div className="screen tunescreen">
          {record ? (
            <>
              <span className="cap1">HOME NOTE</span>
              <span className="bignote">{noteName(record.home)}</span>
              <span className="fine">FINE {fineText(record.fine)}</span>
              <span className="small">
                PRESS TUNE. MOVE IT UNTIL THE
                <br />
                TWO SOUNDS ARE THE SAME NOTE.
              </span>
            </>
          ) : (
            <span className="small">808 SUB IS ALWAYS IN TUNE.</span>
          )}
        </div>
      </div>
      <div className="tunekeys">
        <Key label="TUNE" help="bass-tune" variant={off ? 'dark' : 'sand'} lamp={tuning} pressed={tuning} disabled={off} onPress={onTune} />
        <div className="tunegrp" data-help="bass-note">
          <span className="tiny">NOTE</span>
          <div className="row">
            <Key label="LOWER" variant="dark" disabled={off} onPress={() => onNote(-1)} />
            <Key label="HIGHER" variant="dark" disabled={off} onPress={() => onNote(1)} />
          </div>
        </div>
      </div>
      <div className="tunekeys end">
        <div className="tunegrp" data-help="bass-fine">
          <span className="tiny">FINE</span>
          <div className="row">
            <Key label="−" ariaLabel="FINE −" variant="dark" disabled={off} onPress={() => onFine(-1)} />
            <Key label="+" ariaLabel="FINE +" variant="dark" disabled={off} onPress={() => onFine(1)} />
          </div>
        </div>
      </div>
    </div>
  )
}
