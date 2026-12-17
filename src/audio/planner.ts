import { slotStep } from '../model/arrangement'
import type { Pattern } from '../model/pattern'
import type { Song } from '../model/song'
import { planHit, rollHits, stepDuration, swingDelay, type Hit } from './hits'

/** What one pattern step sounds like. Shared by live playback and export, so the two can't drift apart. */
export interface StepSound {
  /** how late the step starts, in seconds */
  swing: number
  /** each delay is from the swung start; empty when the step is silent */
  hits: { delay: number; hit: Hit }[]
}

export function stepSound(song: Song, pattern: Pattern, index: number): StepSound {
  const step = pattern.steps[index]
  const swing = swingDelay(index, song.tempo, song.swing)
  if (!song.break || !step) return { swing, hits: [] }
  const hit = planHit(step, step.slice === null ? undefined : song.slices[step.slice], song.break.durationSec, song.tempo, song.break.originalTempo)
  // a swung step starts late, so its roll fits in what is left of the step
  return { swing, hits: hit ? rollHits(hit, stepDuration(song.tempo) - swing, step.roll ?? 1) : [] }
}

/** The pattern step a 16th of the arrangement plays, or null for an empty bar. */
export function songStep(song: Song, bar: number, stepInBar: number): { pattern: Pattern; index: number } | null {
  const slot = song.arrangement.slots[bar]
  if (!slot) return null
  const pattern = song.patterns[slot.pattern]
  return { pattern, index: slotStep(slot, pattern.bars, stepInBar) }
}
