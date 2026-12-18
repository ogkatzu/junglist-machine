import { setBassBars, type BassNote, type BassPattern, type BassSoundId, type LineId } from './bass'
import type { PatternBars } from './pattern'

/** SOUND presets: starting points, tuned by ear. `short` also shortens each note's release. */
export const BASS_SOUNDS: Record<BassSoundId, { label: string; mix: number; tone: number; glide: number; short: boolean }> = {
  'deep-sub': { label: 'DEEP SUB', mix: 0.1, tone: 0.2, glide: 0.2, short: false },
  'rolling-reese': { label: 'ROLLING REESE', mix: 0.6, tone: 0.35, glide: 0.2, short: false },
  'warm-bukem': { label: 'WARM BUKEM', mix: 0.35, tone: 0.5, glide: 0.4, short: false },
  'dark-stab': { label: 'DARK STAB', mix: 0.7, tone: 0.15, glide: 0.1, short: true },
}

export const BASS_SOUND_IDS: BassSoundId[] = ['deep-sub', 'rolling-reese', 'warm-bukem', 'dark-stab']
export const LINE_IDS: LineId[] = ['roller', 'half', 'offbeat', 'drift']
export const LINE_LABELS: Record<LineId, string> = { roller: 'ROLLER', half: 'HALF', offbeat: 'OFFBEAT', drift: 'DRIFT' }

/** [start, length, row, slide?] over two bars. Rows: 0 home, 4 the 5th, 6 the 7th, 7 home up. */
type N = [number, number, number, boolean?]
const LINES: Record<LineId, N[]> = {
  // rolling 8ths and 16ths on home, up to the 5th at the end of bar 2
  roller: [[0, 3, 0], [3, 1, 0], [6, 2, 0], [8, 3, 0], [11, 1, 0], [14, 2, 0],
    [16, 3, 0], [19, 1, 0], [22, 2, 0], [24, 3, 0], [27, 1, 0], [28, 4, 4]],
  // long held home notes on beats 1 and 3
  half: [[0, 7, 0], [8, 7, 0], [16, 7, 0], [24, 7, 4]],
  // short notes on the off-beats
  offbeat: [[0, 2, 0], [6, 2, 0], [10, 2, 0], [14, 2, 0],
    [16, 2, 0], [22, 2, 0], [26, 2, 0], [30, 2, 7]],
  // few long notes drifting home → 7th → 5th, sliding
  drift: [[0, 10, 0], [10, 6, 6, true], [16, 10, 4, true], [26, 6, 0, true]],
}

export function linePattern(id: LineId, bars: PatternBars): BassPattern {
  const notes: BassNote[] = LINES[id].map(([start, length, row, slide]) => ({ start, length, row, slide: !!slide }))
  return setBassBars({ bars: 2, notes, line: id }, bars)
}
