import { slotStep } from '../model/arrangement'
import { STEPS_PER_BAR, type Pattern } from '../model/pattern'
import type { RenderRange } from '../model/renderRange'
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

/** One hit in an export, in seconds from the start of the file; end is when it stops sounding. */
export interface TimedHit {
  time: number
  end: number
  hit: Hit
}

/** Every hit in the range, in order. The break is one voice, so each hit is cut when the next one starts. */
export function planRange(song: Song, range: RenderRange): TimedHit[] {
  if (range.kind === 'none') return []
  const stepSec = stepDuration(song.tempo)
  const out: TimedHit[] = []
  for (let n = 0; n < range.bars * STEPS_PER_BAR; n++) {
    const at =
      range.kind === 'pattern'
        ? { pattern: song.patterns[range.pattern], index: n }
        : songStep(song, range.fromBar + Math.floor(n / STEPS_PER_BAR), n % STEPS_PER_BAR)
    if (!at) continue
    const { swing, hits } = stepSound(song, at.pattern, at.index)
    for (const r of hits) {
      const time = n * stepSec + swing + r.delay
      out.push({ time, end: time + r.hit.duration / r.hit.rate, hit: r.hit })
    }
  }
  for (let i = 0; i < out.length - 1; i++) out[i].end = Math.min(out[i].end, out[i + 1].time)
  return out
}
