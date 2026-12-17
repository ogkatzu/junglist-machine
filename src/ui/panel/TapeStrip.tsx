import { ARRANGE_BARS, type Arrangement } from '../../model/arrangement'
import type { RenderRange } from '../../model/renderRange'

const ROW = 32

/** The arrangement as a small read-only strip: the bars going into the file are cobalt, other painted bars dimmed. */
export function TapeStrip({ arrangement, range }: { arrangement: Arrangement; range: RenderRange }) {
  const inRange = (bar: number) => (range.kind === 'loop' || range.kind === 'song') && bar >= range.fromBar && bar < range.fromBar + range.bars
  const label =
    range.kind === 'loop' || range.kind === 'song'
      ? `Bars ${range.fromBar + 1} to ${range.fromBar + range.bars} of ${ARRANGE_BARS} go into the file`
      : 'Nothing from the arrangement goes into the file'
  return (
    <div className="tape recess" role="img" aria-label={label}>
      {Array.from({ length: ARRANGE_BARS / ROW }, (_, r) => (
        <div className="trow" key={r}>
          <span className="tnum">{r * ROW + 1}</span>
          <div className="tcells">
            {Array.from({ length: ROW }, (_, k) => {
              const bar = r * ROW + k
              const cls = inRange(bar) ? 'tcell on' : arrangement.slots[bar] ? 'tcell dim' : 'tcell'
              return <i key={bar} className={bar % 8 === 0 && bar % ROW !== 0 ? `${cls} b8` : cls} />
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
