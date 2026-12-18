import { slotStep } from '../model/arrangement'
import { LANES, rowToMidi, type BassNote, type BassPattern, type Lane } from '../model/bass'
import { BASS_SOUNDS } from '../model/bassPresets'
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

/** 0 when the lane is muted, or another lane is soloed and this one isn't; else its volume. */
export function laneGain(song: Song, lane: Lane): number {
  const m = song.mix[lane]
  if (m.mute) return 0
  if (!m.solo && LANES.some((l) => song.mix[l].solo)) return 0
  return m.volume
}

/** Every hit in the range, in order. The break is one voice, so each hit is cut when the next one starts. */
export function planRange(song: Song, range: RenderRange): TimedHit[] {
  if (range.kind === 'none') return []
  const gain = laneGain(song, 'break')
  if (gain === 0) return []
  const stepSec = stepDuration(song.tempo)
  const out: TimedHit[] = []
  for (let n = 0; n < range.bars * STEPS_PER_BAR; n++) {
    const at =
      range.kind === 'pattern'
        ? { pattern: song.patterns[range.pattern], index: n % song.patterns[range.pattern].steps.length }
        : songStep(song, range.fromBar + Math.floor(n / STEPS_PER_BAR), n % STEPS_PER_BAR)
    if (!at) continue
    const { swing, hits } = stepSound(song, at.pattern, at.index)
    for (const r of hits) {
      const time = n * stepSec + swing + r.delay
      out.push({ time, end: time + r.hit.duration / r.hit.rate, hit: { ...r.hit, gain: r.hit.gain * gain } })
    }
  }
  for (let i = 0; i < out.length - 1; i++) out[i].end = Math.min(out[i].end, out[i + 1].time)
  return out
}

/** One bass note to play. Times in seconds; slideFrom is the MIDI note it glides in from, or null. */
export interface BassEvent {
  time: number
  end: number
  midi: number
  slideFrom: number | null
  /** a short preset: quicker release */
  short: boolean
}

const isShort = (song: Song) => BASS_SOUNDS[song.bass.sound.preset]?.short ?? false

/** The note that ends exactly where `n` starts, in a pattern that loops (a note at step 0 looks at the end). */
function noteBefore(pattern: BassPattern, n: BassNote): BassNote | undefined {
  const at = n.start === 0 ? pattern.bars * STEPS_PER_BAR : n.start
  return pattern.notes.find((m) => m.start + m.length === at)
}

/**
 * Bass notes starting on this 16th of a looping pattern. time is seconds from the step's (unswung)
 * start, end too. slideFrom reads the pattern as a loop; the voice only glides when a note is sounding.
 */
export function bassAtStep(song: Song, pattern: BassPattern, index: number): BassEvent[] {
  const stepSec = stepDuration(song.tempo)
  const swing = swingDelay(index, song.tempo, song.swing)
  return pattern.notes
    .filter((n) => n.start === index)
    .map((n) => {
      const before = n.slide ? noteBefore(pattern, n) : undefined
      return {
        time: swing,
        end: n.length * stepSec,
        midi: rowToMidi(song.key, n.row),
        slideFrom: before ? rowToMidi(song.key, before.row) : null,
        short: isShort(song),
      }
    })
}

/** How many bars from `bar` on the bass row carry straight on through one pattern (A1 A2 …), at least 1. */
export function bassRun(song: Song, bar: number): number {
  const row = song.arrangement.bass
  let run = 1
  for (let b = bar; b + 1 < row.length; b++) {
    const a = row[b]
    const next = row[b + 1]
    if (!a || !next || next.pattern !== a.pattern) break
    const bars = song.bass.patterns[a.pattern].bars
    if (next.bar % bars !== (a.bar + 1) % bars || (a.bar + 1) % bars === 0) break
    run++
  }
  return run
}

/**
 * Bass notes starting on one 16th of the song: the bass row's slot for that bar. A note is cut where its
 * pattern stops carrying on along the row. Times from the step's unswung start.
 */
export function bassAtSongStep(song: Song, bar: number, stepInBar: number): BassEvent[] {
  const slot = song.arrangement.bass[bar]
  if (!slot) return []
  const pattern = song.bass.patterns[slot.pattern]
  const index = slotStep(slot, pattern.bars, stepInBar)
  const left = (bassRun(song, bar) * STEPS_PER_BAR - stepInBar) * stepDuration(song.tempo)
  return bassAtStep(song, pattern, index).map((e) => ({ ...e, end: Math.min(e.end, left) }))
}

/** Every bass note in the range, seconds from the start of the file. Empty when the bass lane is silent. */
export function planBass(song: Song, range: RenderRange): BassEvent[] {
  if (range.kind === 'none' || laneGain(song, 'bass') === 0) return []
  const stepSec = stepDuration(song.tempo)
  const total = range.bars * STEPS_PER_BAR
  const pattern = song.bass.patterns[song.bass.current]
  const out: BassEvent[] = []
  // a slide only counts when the previous note really ends where this one starts in the file
  let prev: { endStep: number; midi: number } | null = null
  for (let n = 0; n < total; n++) {
    const events =
      range.kind === 'pattern'
        ? bassAtStep(song, pattern, n % (pattern.bars * STEPS_PER_BAR))
        : bassAtSongStep(song, range.fromBar + Math.floor(n / STEPS_PER_BAR), n % STEPS_PER_BAR)
    for (const e of events) {
      const lengthSteps = Math.min(Math.round(e.end / stepSec), total - n)
      const slideFrom = e.slideFrom !== null && prev && prev.endStep === n ? prev.midi : null
      out.push({ time: n * stepSec + e.time, end: (n + lengthSteps) * stepSec, midi: e.midi, slideFrom, short: e.short })
      prev = { endStep: n + lengthSteps, midi: e.midi }
    }
  }
  return out
}
