import type { Slice } from '../model/breakInfo'
import type { Step } from '../model/pattern'

/** One slice playback, in break (buffer) seconds. */
export interface Hit {
  /** where to start reading; from the reversed break when reverse is true */
  offset: number
  /** how much of the buffer to play, in buffer seconds */
  duration: number
  /** playback speed: tempo fit × pitch */
  rate: number
  reverse: boolean
  gain: number
}

/** Length of one 16th note in seconds. */
export function stepDuration(tempo: number): number {
  return 60 / tempo / 4
}

/** Off-beat 16ths are pushed late by up to half a step at full swing. */
export function swingDelay(stepIndex: number, tempo: number, swing: number): number {
  return stepIndex % 2 === 1 ? swing * stepDuration(tempo) * 0.5 : 0
}

export function planHit(
  step: Step,
  slice: Slice | undefined,
  breakDurationSec: number,
  tempo: number,
  originalTempo: number,
): Hit | null {
  if (step.slice === null || step.muted || !slice) return null
  return {
    offset: step.reverse ? breakDurationSec - slice.end : slice.start,
    duration: (slice.end - slice.start) * step.length,
    rate: (tempo / originalTempo) * 2 ** (step.pitch / 12),
    reverse: step.reverse,
    gain: step.volume,
  }
}

const ROLL_FADE = 0.85

/**
 * One step's hit repeated roll times, evenly across the step. Each repeat is a little
 * quieter and lasts at most one gap, so a fast roll buzzes instead of smearing.
 */
export function rollHits(hit: Hit, stepSec: number, roll: number): { delay: number; hit: Hit }[] {
  if (roll <= 1) return [{ delay: 0, hit }]
  const gap = stepSec / roll
  const duration = Math.min(hit.duration, gap * hit.rate)
  return Array.from({ length: roll }, (_, i) => ({
    delay: i * gap,
    hit: { ...hit, duration, gain: hit.gain * ROLL_FADE ** i },
  }))
}
