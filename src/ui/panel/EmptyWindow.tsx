import { useRef } from 'react'
import { AUDIO_ACCEPT } from './Cartridge'
import { STARTER_BREAKS } from '../../audio/starters'
import { Key } from './Key'

/** The display window before a break is loaded: an invitation to drop one in, or start with a built-in break. */
export function EmptyWindow({
  error,
  onLoadFile,
  onStarter,
  busy = false,
}: {
  error: string | null
  onLoadFile(f: File): void
  onStarter(file: string): void
  /** a starter break is loading: its keys rest until it lands */
  busy?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div
      className="bezel empty"
      data-testid="drop-target"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const f = e.dataTransfer?.files?.[0]
        if (f) onLoadFile(f)
      }}
    >
      <div className="screen emptyscreen">
        <img src={`${import.meta.env.BASE_URL}img/empty-break.png`} alt="" />
        <div className="invite">
          <p>Drop a drum break here to start, or pick a file from your computer.</p>
          <Key label="CHOOSE A FILE" variant="go" help="choose-file" onPress={() => input.current?.click()} />
          <div className="starters" data-help="starters">
            <span>or start with:</span>
            {STARTER_BREAKS.map((b) => (
              <Key key={b.file} label={b.label} disabled={busy} onPress={() => onStarter(b.file)} />
            ))}
          </div>
          {error && (
            <p role="alert" className="loaderr">
              {error}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={AUDIO_ACCEPT}
        aria-label="Pick a break file"
        className="sr-only"
        data-help="choose-file"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onLoadFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
