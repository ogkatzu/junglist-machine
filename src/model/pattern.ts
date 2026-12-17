import { remapSliceIndex } from './breakInfo'

export const STEPS_PER_BAR = 16
export type PatternId = 'A' | 'B' | 'C'
export type PatternBars = 1 | 2 | 4
export type Roll = 1 | 2 | 3 | 4
/** The groove presets (see grooves.ts). Declared here so a pattern can remember which one it came from. */
export type GrooveId = 'amen' | 'two-step' | 'half' | 'think' | 'chop' | 'ghost' | 'sparse' | 'fill'

export interface Step {
  /** index into song.slices, or null for silence */
  slice: number | null
  /** semitones, -12..12 */
  pitch: number
  /** 0..1 */
  volume: number
  /** fraction of the slice that plays, 0.1..1 */
  length: number
  reverse: boolean
  muted: boolean
  /** how many evenly spaced hits the step plays; missing means 1 */
  roll?: Roll
}

export interface Pattern {
  bars: PatternBars
  /** bars * 16 steps */
  steps: Step[]
  /** the groove preset this pattern last came from; lights its key */
  preset?: GrooveId
}

export function emptyStep(): Step {
  return { slice: null, pitch: 0, volume: 0.9, length: 1, reverse: false, muted: false, roll: 1 }
}

export function emptyPattern(bars: PatternBars = 2): Pattern {
  return { bars, steps: Array.from({ length: bars * STEPS_PER_BAR }, emptyStep) }
}

/** The break playing in order: each slice sits on the step where it falls in the original. */
export function originalOrderPattern(
  bars: PatternBars,
  sliceStarts: number[],
  breakDurationSec: number,
  breakBars: number,
): Pattern {
  const p = emptyPattern(bars)
  const total = bars * STEPS_PER_BAR
  const breakSteps = breakBars * STEPS_PER_BAR
  for (let offset = 0; offset < total; offset += breakSteps) {
    sliceStarts.forEach((start, k) => {
      const at = offset + Math.round((start / breakDurationSec) * breakSteps)
      if (at < total) p.steps[at] = { ...p.steps[at], slice: k }
    })
  }
  return p
}

export function setPatternBars(p: Pattern, bars: PatternBars): Pattern {
  const total = bars * STEPS_PER_BAR
  const steps = Array.from({ length: total }, (_, i) => ({ ...p.steps[i % p.steps.length] }))
  return { ...p, bars, steps }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function updateStep(p: Pattern, index: number, patch: Partial<Step>): Pattern {
  if (index < 0 || index >= p.steps.length) return p
  const next = { ...p.steps[index], ...patch }
  next.pitch = clamp(Math.round(next.pitch), -12, 12)
  next.volume = clamp(next.volume, 0, 1)
  next.length = clamp(next.length, 0.1, 1)
  if (next.roll !== undefined) next.roll = (Number.isFinite(next.roll) ? clamp(Math.round(next.roll), 1, 4) : 1) as Roll
  // compare with defaults filled in, so a step saved before a field existed counts as unchanged
  const was = { ...emptyStep(), ...p.steps[index] }
  const now = { ...emptyStep(), ...next }
  if ((Object.keys(now) as (keyof Step)[]).every((k) => was[k] === now[k])) return p
  const steps = p.steps.slice()
  steps[index] = next
  return { ...p, steps }
}

export function remapPattern(p: Pattern, oldCount: number, newCount: number): Pattern {
  return {
    ...p,
    steps: p.steps.map((s) => (s.slice === null ? s : { ...s, slice: remapSliceIndex(s.slice, oldCount, newCount) })),
  }
}
