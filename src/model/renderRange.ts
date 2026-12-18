import { lastPaintedBar } from './arrangement'
import { STEPS_PER_BAR, type PatternId } from './pattern'
import type { Song } from './song'

/** What EXPORT renders. seconds is the music only, without the tail. */
export type RenderRange =
  | { kind: 'loop' | 'song'; fromBar: number; bars: number; seconds: number }
  | { kind: 'pattern'; pattern: PatternId; bars: number; seconds: number }
  | { kind: 'none' }

const barsToSec = (bars: number, tempo: number) => (bars * STEPS_PER_BAR * 60) / tempo / 4

const hasBassNotes = (song: Song) => Object.values(song.bass.patterns).some((p) => p.notes.length > 0)

/**
 * The loop when it's on, else bar 1 to the last painted bar on either row, else the current patterns
 * (the longer of the break's and the bass's); nothing with no break and no bass notes.
 */
export function renderRange(song: Song): RenderRange {
  if (!song.break && !hasBassNotes(song)) return { kind: 'none' }
  const a = song.arrangement
  if (a.loop?.on) {
    const bars = a.loop.end - a.loop.start
    return { kind: 'loop', fromBar: a.loop.start, bars, seconds: barsToSec(bars, song.tempo) }
  }
  const last = lastPaintedBar(a)
  if (last >= 0) return { kind: 'song', fromBar: 0, bars: last + 1, seconds: barsToSec(last + 1, song.tempo) }
  const bassBars = song.bass.patterns[song.bass.current].bars
  const bars = song.break ? Math.max(song.patterns[song.current].bars, bassBars) : bassBars
  return { kind: 'pattern', pattern: song.current, bars, seconds: barsToSec(bars, song.tempo) }
}
