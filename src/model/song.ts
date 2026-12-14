export type NoteName =
  | 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F'
  | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B'

export type ScaleName = 'natural-minor' | 'dorian' | 'major'

/** The whole song as plain, JSON-serializable data. */
export interface Song {
  version: 1
  name: string
  /** BPM, 150–185 */
  tempo: number
  /** 0–0.3 */
  swing: number
  key: { root: NoteName; scale: ScaleName }
}

export const TEMPO_MIN = 150
export const TEMPO_MAX = 185
export const DEFAULT_TEMPO = 170

export function createSong(name = 'Untitled'): Song {
  return {
    version: 1,
    name,
    tempo: DEFAULT_TEMPO,
    swing: 0.1,
    key: { root: 'A', scale: 'natural-minor' },
  }
}

export function clampTempo(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_TEMPO
  const clamped = Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, bpm))
  return Math.round(clamped * 10) / 10
}

export function setTempo(song: Song, bpm: number): Song {
  return { ...song, tempo: clampTempo(bpm) }
}
