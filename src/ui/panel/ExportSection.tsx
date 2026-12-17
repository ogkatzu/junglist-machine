import type { RenderRange } from '../../model/renderRange'
import type { Song } from '../../model/song'
import { Key } from './Key'
import { Led } from './Led'
import { TapeStrip } from './TapeStrip'

export interface LastExport {
  file: string
  kind: 'loop' | 'song' | 'pattern'
  seconds: number
  bytes: number
  at: Date
}

export interface ExportSectionProps {
  song: Song
  range: RenderRange
  fileName: string
  onFileName(name: string): void
  onRender(): void
  /** meter segments lit, 0–12, or null when not rendering */
  progress: number | null
  last: LastExport | null
  error: string | null
}

const METER = 12
const KINDS = ['song', 'loop', 'pattern'] as const

/** m:ss, rounded to the second */
function clock(seconds: number): string {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const two = (n: number) => String(n).padStart(2, '0')

function hint(range: RenderRange): string {
  if (range.kind === 'loop') return 'TURN THE LOOP OFF IN ARRANGE TO RENDER THE WHOLE SONG.'
  if (range.kind === 'pattern') return `NOTHING ARRANGED YET, SO THIS RENDERS PATTERN ${range.pattern}.`
  if (range.kind === 'song') return `BARS 1 TO ${range.bars}, AND THE LAST HIT RINGS OUT.`
  return ''
}

/** EXPORT: what will render, the file name, RENDER with its meter; on the right the bars on tape and the last export. */
export function ExportSection(p: ExportSectionProps) {
  const { range } = p
  const rendering = p.progress !== null
  const where = range.kind === 'loop' || range.kind === 'song' ? `${range.fromBar + 1}-${range.fromBar + range.bars}` : range.kind === 'pattern' ? range.pattern : null
  return (
    <section className="rowC exportsec">
      <div className="xdeck plate">
        <i className="screw tl" aria-hidden="true" />
        <i className="screw tr" style={{ ['--r' as string]: '-20deg' }} aria-hidden="true" />
        <div className="strip">EXPORT · WAV 44.1K 16-BIT</div>
        <div data-help="will-render">
          <div className="lab">WILL RENDER</div>
          <ul className="xsrcs">
            {KINDS.map((k) => (
              <li key={k} className={range.kind === k ? 'xsrc on' : 'xsrc'}>
                <i className={range.kind === k ? 'lamp lit' : 'lamp'} aria-hidden="true" />
                <span>{k.toUpperCase()}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="xread recess">
          {where === null || range.kind === 'none' ? (
            <span className="xnone">LOAD A BREAK FIRST</span>
          ) : (
            <>
              <Led text={where} size={30} />
              <Led text={clock(range.seconds)} size={30} />
            </>
          )}
        </div>
        <label className="xname" data-help="file-name">
          <span className="lab">FILE NAME</span>
          <span className="xfield">
            <input aria-label="File name" value={p.fileName} maxLength={64} spellCheck={false} onChange={(e) => p.onFileName(e.target.value)} />
            <span className="xext">.WAV</span>
          </span>
        </label>
        <div className="xgo">
          <Key help="render" label="RENDER" variant="go" big pressed={rendering} disabled={rendering || range.kind === 'none'} onPress={p.onRender} />
          <div className="xprog">
            <span className="lab">PROGRESS</span>
            <div className="xmeter recess" role="progressbar" aria-label="Render progress" aria-valuemin={0} aria-valuemax={METER} aria-valuenow={p.progress ?? 0}>
              {Array.from({ length: METER }, (_, i) => (
                <i key={i} className={i < (p.progress ?? 0) ? 'on' : undefined} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="xside">
        <div className="plate xtape" data-help="on-tape">
          <div className="strip">ON TAPE</div>
          <TapeStrip arrangement={p.song.arrangement} range={range} />
          <p className="xhint">{hint(range)}</p>
        </div>
        <div className="plate xlast" data-help="last-export">
          <div className="lab">LAST EXPORT</div>
          {p.last ? (
            <p className="xlastline">
              {`${p.last.file.toUpperCase()} · ${p.last.kind.toUpperCase()} · ${clock(p.last.seconds)} · ${(p.last.bytes / 1048576).toFixed(1)} MB · ${two(p.last.at.getHours())}:${two(p.last.at.getMinutes())}`}
            </p>
          ) : (
            <p className="xlastline dim">NOTHING EXPORTED YET.</p>
          )}
          {p.error && (
            <p className="xerr" role="alert">
              {p.error}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
