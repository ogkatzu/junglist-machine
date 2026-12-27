import type { BassValues } from './bass'

/** One sample in the library. The audio bytes live elsewhere, keyed by the same id. */
export interface BassRecord {
  /** SHA-256 of the sample's bytes */
  id: string
  name: string
  /** MIDI note the sample sounds at, the note that plays on the home row */
  home: number
  /** tuning in hundredths of a semitone, a multiple of FINE_STEP */
  fine: number
  /** the fader values it was last played with */
  last: BassValues
  addedAt: number
}

export const HOME_MIN = 21
export const HOME_MAX = 60
export const FINE_STEP = 10
export const FINE_MAX = 50
export const NAME_MAX = 24
/** A1: where an unsure home note starts. */
export const HOME_DEFAULT = 33

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** "Dred Bass - 4A.wav" → "DRED BASS": no extension, no trailing key tag. */
export function bassNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.[^./\\]*$/, '')
    .replace(/\s*-\s*\d{1,2}[AB]$/i, '')
    .trim()
    .toUpperCase()
    .slice(0, NAME_MAX)
    .trim()
}

export function sortRecords(list: BassRecord[]): BassRecord[] {
  return [...list].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function nudgeHome(r: BassRecord, semitones: number): BassRecord {
  return { ...r, home: clamp(r.home + semitones, HOME_MIN, HOME_MAX) }
}

export function nudgeFine(r: BassRecord, steps: number): BassRecord {
  return { ...r, fine: clamp(r.fine + steps * FINE_STEP, -FINE_MAX, FINE_MAX) }
}

/** 33 → 'A1', 44 → 'G#2' (MIDI octaves: C-1 is 0). */
export function noteName(midi: number): string {
  return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1)
}
