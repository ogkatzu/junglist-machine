import type { SaveStatus } from '../../state/useAutosave'
import { Key } from './Key'

const STATUS_WORD: Record<SaveStatus, string> = { saved: 'SAVED', saving: 'SAVING', off: 'NOT SAVED' }

const STAGES = ['CHOP+GROOVE', 'BASS', 'PADS', 'VOCALS', 'EFFECTS', 'ARRANGE', 'EXPORT']

/** Nameplate, the project name key (opens PROJECTS) with its save readout, the stage keys (CHOP+GROOVE, BASS, ARRANGE and EXPORT work so far) and the model badge. */
export type View = 'steps' | 'bass' | 'arrange' | 'export'

/** the stage keys that work so far, and the view each one shows */
const LIVE: Record<string, View> = { 'CHOP+GROOVE': 'steps', BASS: 'bass', ARRANGE: 'arrange', EXPORT: 'export' }

/** each view's stage key, as named in the help content */
const HELP_ID: Record<View, string> = { steps: 'stage-steps', bass: 'stage-bass', arrange: 'stage-arrange', export: 'stage-export' }

export function Header({
  projectName,
  saveStatus,
  onProjects,
  view,
  onView,
  helpOpen = false,
  onHelp,
}: {
  projectName: string
  saveStatus: SaveStatus
  onProjects(): void
  view: View
  onView(v: View): void
  helpOpen?: boolean
  onHelp?(): void
}) {
  const name = projectName.toUpperCase()
  return (
    <header className="brand">
      <h1 className="wm">
        <i className="screw l" aria-hidden="true" />
        Junglist Machine
        <i className="screw r" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
      </h1>
      <button type="button" className="projkey" data-help="project" aria-label={`Projects: ${name}`} aria-haspopup="dialog" onClick={onProjects}>
        <span className="cap">{name} ▾</span>
      </button>
      <span data-help="save-status" className={saveStatus === 'off' ? 'savestate off' : 'savestate'} aria-label="Save status" title={saveStatus === 'off' ? "This browser isn't keeping your work" : undefined}>
        {STATUS_WORD[saveStatus]}
      </span>
      <nav className="stages" aria-label="Stages">
        {STAGES.map((s) =>
          LIVE[s] ? (
            <Key key={s} help={HELP_ID[LIVE[s]]} label={s} variant={LIVE[s] === view ? 'sel' : 'dark'} className="stage" lamp={LIVE[s] === view} pressed={LIVE[s] === view} onPress={() => onView(LIVE[s])} />
          ) : (
            <Key key={s} help="stage-later" label={s} variant="dark" className="stage" lamp={false} disabled title="Coming in a later phase" />
          ),
        )}
      </nav>
      <Key help="help" label="HELP" ariaLabel="Help" variant="dark" className="helpkey" lamp={helpOpen} pressed={helpOpen} onPress={() => onHelp?.()} />
      <div className="model">
        <b>JM-01</b>
      </div>
    </header>
  )
}
