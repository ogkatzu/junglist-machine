import { STEPS_PER_BAR, type PatternBars, type PatternId } from './pattern'
import type { NoteName, ScaleName } from './song'

/** The built-in sound's id; a library sample's id is the SHA-256 of its bytes. */
export const SUB_808 = '808-sub'
export type LineId = 'roller' | 'half' | 'offbeat' | 'drift'

/** Rows on the note screen: the home note, the next six scale notes, home an octave up. */
export const BASS_ROWS = 8

export interface BassNote {
  /** step where it starts, 0 .. bars*16-1 */
  start: number
  /** in steps, >= 1; never runs past the next note or the pattern end */
  length: number
  /** row on the note screen: 0 = home note, 7 = home an octave up */
  row: number
  /** glide in from the previous sounding note */
  slide: boolean
}

export interface BassPattern {
  bars: PatternBars
  /** sorted by start, never overlapping (mono) */
  notes: BassNote[]
  /** the LINE preset it last came from; lights its key */
  line?: LineId
}

export interface BassValues {
  /** 0 = clean, 1 = dirty (saturation) */
  grit: number
  /** 0 = dark, 1 = bright (low-pass; 1 is fully open) */
  filter: number
  /** 0 = short, 1 = long (how long a note rings after it ends) */
  tail: number
  /** 0 = quick, 1 = slow (slide time) */
  glide: number
  /** a sample plays once (false) or loops while the note is held (true); ignored by 808 SUB */
  loop: boolean
}

export interface BassSound extends BassValues {
  /** SUB_808 or a library sample's SHA-256 */
  id: string
}

/** 808 SUB as picked by ear in the sound lab (GRIT 2.5, TAIL 0.25 s, GLIDE 0.12 s). */
export const SUB_808_START: BassValues = { grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false }
export const SAMPLE_START: BassValues = { grit: 0.12, filter: 0.9, tail: 0.66, glide: 0.74, loop: false }

export const isSampleId = (id: string): boolean => /^[0-9a-f]{64}$/.test(id)

/** What the voice plays: the sound itself, or 808 SUB's start settings when its sample isn't available. */
export function voiceSound(sound: BassSound, sampleAvailable: boolean): BassSound {
  return sound.id === SUB_808 || sampleAvailable ? sound : { id: SUB_808, ...SUB_808_START }
}

export interface Bass {
  sound: BassSound
  patterns: Record<PatternId, BassPattern>
  current: PatternId
}

export interface LaneMix {
  /** 0..1 */
  volume: number
  mute: boolean
  solo: boolean
}

export type Lane = 'break' | 'bass'
export const LANES: Lane[] = ['break', 'bass']

type Key = { root: NoteName; scale: ScaleName }

const NOTE_NAMES: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SCALES: Record<ScaleName, number[]> = {
  'natural-minor': [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
}

export function emptyBassPattern(bars: PatternBars = 2): BassPattern {
  return { bars, notes: [] }
}

export function defaultBass(): Bass {
  return {
    sound: { id: SUB_808, ...SUB_808_START },
    patterns: { A: emptyBassPattern(), B: emptyBassPattern(), C: emptyBassPattern() },
    current: 'A',
  }
}

export function defaultMix(): Record<Lane, LaneMix> {
  return {
    break: { volume: 0.8, mute: false, solo: false },
    bass: { volume: 0.8, mute: false, solo: false },
  }
}

/** Semitones above the root for a row (row 7 is the root an octave up). */
function rowInterval(scale: ScaleName, row: number): number {
  const steps = SCALES[scale] ?? SCALES['natural-minor']
  const r = Math.max(0, Math.min(BASS_ROWS - 1, Math.floor(row)))
  return r === 7 ? 12 : steps[r]
}

/** MIDI note of a row; the root sits in octave 1 (A1 = 33 = 55 Hz). */
export function rowToMidi(key: Key, row: number): number {
  return 24 + Math.max(0, NOTE_NAMES.indexOf(key.root)) + rowInterval(key.scale, row)
}

export function rowName(key: Key, row: number): NoteName {
  return NOTE_NAMES[(rowToMidi(key, row) - 24) % 12]
}

const total = (p: BassPattern) => p.bars * STEPS_PER_BAR
/** Any note edit drops the LINE lamp. */
const edited = (p: BassPattern, notes: BassNote[]): BassPattern => ({ bars: p.bars, notes })

/** Places a 1-step note: a note covering the step is cut short there, a note starting there is replaced. */
export function addBassNote(p: BassPattern, start: number, row: number): BassPattern {
  if (!Number.isInteger(start) || start < 0 || start >= total(p)) return p
  if (!Number.isInteger(row) || row < 0 || row >= BASS_ROWS) return p
  const notes: BassNote[] = []
  for (const n of p.notes) {
    if (n.start === start) continue
    if (n.start < start && n.start + n.length > start) notes.push({ ...n, length: start - n.start })
    else notes.push(n)
  }
  notes.push({ start, length: 1, row, slide: false })
  notes.sort((a, b) => a.start - b.start)
  return edited(p, notes)
}

export function resizeBassNote(p: BassPattern, index: number, length: number): BassPattern {
  const n = p.notes[index]
  if (!n || !Number.isFinite(length)) return p
  const limit = (p.notes[index + 1]?.start ?? total(p)) - n.start
  const next = Math.max(1, Math.min(limit, Math.round(length)))
  if (next === n.length) return p
  const notes = p.notes.slice()
  notes[index] = { ...n, length: next }
  return edited(p, notes)
}

export function deleteBassNote(p: BassPattern, index: number): BassPattern {
  if (!p.notes[index]) return p
  return edited(p, p.notes.filter((_, i) => i !== index))
}

export function toggleBassSlide(p: BassPattern, index: number): BassPattern {
  const n = p.notes[index]
  if (!n) return p
  const notes = p.notes.slice()
  notes[index] = { ...n, slide: !n.slide }
  return edited(p, notes)
}

/** Shrinking drops or trims notes past the end; growing repeats the line. Keeps the LINE lamp. */
export function setBassBars(p: BassPattern, bars: PatternBars): BassPattern {
  if (bars === p.bars) return p
  const end = bars * STEPS_PER_BAR
  const len = total(p)
  const notes: BassNote[] = []
  for (let offset = 0; offset < end; offset += len) {
    for (const n of p.notes) {
      const start = n.start + offset
      if (start >= end) break
      notes.push({ ...n, start, length: Math.min(n.length, end - start) })
    }
  }
  return p.line ? { bars, notes, line: p.line } : { bars, notes }
}
