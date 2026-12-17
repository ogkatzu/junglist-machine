import { chopEqual } from '../model/breakInfo'
import { createSong, type Song } from '../model/song'
import { applySongAction } from '../state/songReducer'

/** Amen loaded (7.03 s, 16 equal slices), pattern A = the break in order over 2 bars, every step filled. */
export function amenSong(): Song {
  let s = applySongAction(createSong(), {
    type: 'loadBreak',
    info: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6 },
    slices: chopEqual(7.03, 16).map((x) => ({ ...x, kind: 's' as const })),
  })
  for (let i = 0; i < 32; i++) s = applySongAction(s, { type: 'setStep', index: i, patch: { slice: i % 16 } })
  return s
}

/** amenSong arranged: bar 1 = A (set to 1 bar), bar 2 = empty, bar 3 = B (1 bar, only step 0 = slice 5). */
export function arrangedSong(): Song {
  let s = amenSong()
  s = applySongAction(s, { type: 'setPattern', id: 'B' })
  s = applySongAction(s, { type: 'setBars', bars: 1 })
  s = applySongAction(s, { type: 'setStep', index: 0, patch: { slice: 5 } })
  s = applySongAction(s, { type: 'paintBars', from: 2, to: 2 })
  s = applySongAction(s, { type: 'setPattern', id: 'A' })
  s = applySongAction(s, { type: 'setBars', bars: 1 })
  s = applySongAction(s, { type: 'paintBars', from: 0, to: 0 })
  return s
}
