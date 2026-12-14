import { Key } from './Key'

const STAGES = ['CHOP+GROOVE', 'BASS', 'PADS', 'VOCALS', 'EFFECTS', 'ARRANGE', 'EXPORT']

/** Nameplate, project name, the stage keys (only Chop+Groove exists so far) and the model badge. */
export function Header({ projectName }: { projectName: string }) {
  return (
    <header className="brand">
      <h1 className="wm">
        <i className="screw l" aria-hidden="true" />
        Junglist Machine
        <i className="screw r" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
      </h1>
      <span className="proj">{projectName.toUpperCase()}</span>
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
