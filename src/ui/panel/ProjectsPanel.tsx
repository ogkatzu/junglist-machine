import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ProjectMeta } from '../../storage/store'
import { Key } from './Key'
import { formatWhen } from './when'

const NAME_MAX = 32
/** a pressed DELETE waits this long for its second press */
const SURE_MS = 4000

export interface ProjectsPanelProps {
  /** newest first */
  projects: ProjectMeta[]
  currentId: string | null
  /** the open project's name as it is now, which may be ahead of what is stored */
  currentName: string
  storageOff: boolean
  /** a plain-words note, like a refused import */
  message: string | null
  now?: number
  onOpen(id: string): void
  onNew(): void
  onRename(name: string): void
  onDuplicate(): void
  onDelete(): void
  /** saves the open project as <name>.jungle */
  onExport(name: string): void
  onImport(file: File): void
  onClose(): void
}

/** The project list over the main area. RENAME, DUPLICATE, DELETE and EXPORT FILE act on the open project. */
export function ProjectsPanel(p: ProjectsPanelProps) {
  // the open row is a name field: for RENAME, or for the file name EXPORT FILE saves under
  const [editing, setEditing] = useState<'rename' | 'export' | null>(null)
  const [draft, setDraft] = useState('')
  const [sure, setSure] = useState(false)
  const dialog = useRef<HTMLElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => dialog.current?.focus(), [])
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), SURE_MS)
    return () => clearTimeout(t)
  }, [sure])

  const stored = p.projects.some((x) => x.id === p.currentId)
  const rows: { id: string; name: string; when: string }[] = [
    ...(!stored && p.currentId ? [{ id: p.currentId, name: p.currentName, when: 'NOT SAVED YET' }] : []),
    ...p.projects.map((x) => ({ id: x.id, name: x.id === p.currentId ? p.currentName : x.name, when: formatWhen(x.updatedAt, p.now) })),
  ]

  /** any key but DELETE disarms SURE? */
  const act = (f: () => void) => () => {
    setSure(false)
    f()
  }

  function commitName() {
    const mode = editing
    setEditing(null)
    if (mode === 'export') p.onExport(draft)
    else if (mode === 'rename' && draft.trim() && draft !== p.currentName) p.onRename(draft)
  }

  const edit = (mode: 'rename' | 'export') =>
    act(() => {
      setDraft(p.currentName)
      setEditing(mode)
    })

  function onNameKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') commitName()
    else if (e.key === 'Escape') {
      // cancels the name field only, not the panel
      e.stopPropagation()
      setEditing(null)
    }
  }

  return (
    <div className="projshade">
      <section
        ref={dialog}
        className="projpanel"
        role="dialog"
        aria-modal="true"
        aria-label="Projects"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') p.onClose()
        }}
      >
        <i className="screw tl" aria-hidden="true" />
        <i className="screw tr" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
        <div className="strip">PROJECTS</div>
        <div className="projbody">
          <ul className="projlist recess" aria-label="Projects" data-help="project-list">
            {rows.map((r) =>
              editing && r.id === p.currentId ? (
                <li key={r.id} className="prow cur">
                  <input
                    className="pname-in"
                    aria-label={editing === 'export' ? 'Export file name' : 'Project name'}
                    data-help={editing === 'export' ? 'export-file' : 'rename'}
                    value={draft}
                    maxLength={NAME_MAX}
                    autoFocus
                    spellCheck={false}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onNameKey}
                    onBlur={() => (editing === 'rename' ? commitName() : setEditing(null))}
                  />
                </li>
              ) : (
                <li key={r.id} className={r.id === p.currentId ? 'prow cur' : 'prow'}>
                  <button type="button" aria-current={r.id === p.currentId ? 'true' : undefined} onClick={act(() => r.id !== p.currentId && p.onOpen(r.id))}>
                    <span className="pname">{r.name.toUpperCase()}</span>
                    <span className="pwhen">{r.when}</span>
                  </button>
                </li>
              ),
            )}
          </ul>
          <div className="projkeys">
            <Key help="new" under="NEW" variant="sand" onPress={act(p.onNew)} />
            <Key help="rename" under="RENAME" onPress={edit('rename')} />
            <Key help="duplicate" under="DUPLICATE" onPress={act(p.onDuplicate)} />
            <Key
              help="delete"
              under={sure ? 'SURE?' : 'DELETE'}
              variant="dark"
              lamp={sure}
              onPress={() => {
                if (!sure) return setSure(true)
                setSure(false)
                p.onDelete()
              }}
            />
            <span className="projgap" aria-hidden="true" />
            <Key help="export-file" under="EXPORT FILE" onPress={edit('export')} />
            <Key
              help="import-file"
              under="IMPORT FILE"
              onPress={() => {
                setSure(false)
                fileInput.current?.click()
              }}
            />
            <input
              ref={fileInput}
              type="file"
              accept=".jungle,application/json"
              aria-label="Choose a project file"
              data-help="import-file"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) p.onImport(f)
              }}
            />
          </div>
        </div>
        <div className="projfoot">
          <p className="projnote" role="alert">
            {p.message ?? (p.storageOff ? "This browser isn't keeping your work. Use EXPORT FILE to keep a copy." : '')}
          </p>
          <Key help="projects-close" under="CLOSE" variant="dark" onPress={act(p.onClose)} />
        </div>
      </section>
    </div>
  )
}
