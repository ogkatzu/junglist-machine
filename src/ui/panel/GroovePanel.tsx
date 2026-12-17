import { GROOVES, type GrooveId } from '../../model/grooves'
import { Key } from './Key'

const HINT = 'Pick a groove. Press it again for a fresh take.'

/** Eight starting grooves built from the break's own hits; the lit one deals fresh takes. */
export function GroovePanel({ current, disabled, onPick }: { current: GrooveId | null; disabled: boolean; onPick(id: GrooveId): void }) {
  return (
    <div className="grp grooves">
      <div className="sect">GROOVES</div>
      <div className="gkeys" role="group" aria-label="Grooves" title={HINT} data-help="grooves">
        {GROOVES.map((g) => (
          <Key
            key={g.id}
            label={g.key}
            variant={current === g.id ? 'sel' : 'sand'}
            ariaLabel={g.name}
            title={current === g.id ? 'Press again for a fresh take' : g.name}
            pressed={current === g.id}
            disabled={disabled}
            onPress={() => onPick(g.id)}
          />
        ))}
      </div>
    </div>
  )
}
