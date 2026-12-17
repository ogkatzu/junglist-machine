import type { SaveStatus } from '../../state/useAutosave'
import { Key } from './Key'

const STATUS_WORD: Record<SaveStatus, string> = { saved: 'SAVED', saving: 'SAVING', off: 'NOT SAVED' }

const STAGES = ['CHOP+GROOVE', 'BASS', 'PADS', 'VOCALS', 'EFFECTS', 'ARRANGE', 'EXPORT']

/** Nameplate, the project name key (opens PROJECTS) with its save readout, the stage keys (only Chop+Groove exists so far) and the model badge. */
export function Header({ projectName, saveStatus, onProjects }: { projectName: string; saveStatus: SaveStatus; onProjects(): void }) {
  const name = projectName.toUpperCase()
  return (
    <header className="brand">
      <h1 className="wm">
        <i className="screw l" aria-hidden="true" />
        Junglist Machine
        <i className="screw r" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
      </h1>
      <button type="button" className="projkey" aria-label={`Projects: ${name}`} aria-haspopup="dialog" onClick={onProjects}>
        <span className="cap">{name} ▾</span>
      </button>
      <span className={saveStatus === 'off' ? 'savestate off' : 'savestate'} aria-label="Save status" title={saveStatus === 'off' ? "This browser isn't keeping your work" : undefined}>
        {STATUS_WORD[saveStatus]}
      </span>
      <nav className="stages" aria-label="Stages">
        {STAGES.map((s, i) =>
          i === 0 ? (
            <Key key={s} label={s} variant="sel" className="stage" lamp pressed />
          ) : (
            <Key key={s} label={s} variant="dark" className="stage" lamp={false} disabled title="Coming in a later phase" />
          ),
        )}
      </nav>
      <div className="model">
        <b>JM-01</b>
      </div>
    </header>
  )
}
