import type { LineId } from '../../model/bass'
import { LINE_IDS, LINE_LABELS } from '../../model/bassPresets'
import { Key } from './Key'

/** Four basslines to start from: each writes a whole line into the bass pattern. */
export function LinePanel({ current, onPick }: { current: LineId | null; onPick(id: LineId): void }) {
  return (
    <div className="grp">
      <div className="sect">LINE</div>
      <div className="keys" role="group" aria-label="Lines" data-help="bass-line">
        {LINE_IDS.map((id) => (
          <Key key={id} under={LINE_LABELS[id]} ariaLabel={LINE_LABELS[id]} lamp={current === id} pressed={current === id} onPress={() => onPick(id)} />
        ))}
      </div>
    </div>
  )
}
