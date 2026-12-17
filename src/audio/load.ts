import { chopEqual, guessBars, originalTempo, type BreakInfo, type Slice } from '../model/breakInfo'
import { classifyBreak } from './analysis/classify'

/** A load failure; the message is shown to the user as is. */
export class BreakLoadError extends Error {}

const MAX_BYTES = 50 * 1024 * 1024
/** breaks are seconds long; a whole song would be sped up to a squeal and eat memory */
const MAX_SECONDS = 30
const MIN_SECONDS = 0.05

/** Decodes a break's file bytes. The decoder gets a copy, since decoding may use up the buffer it is given. */
export async function decodeBreakBytes(bytes: ArrayBuffer, decode: (buf: ArrayBuffer) => Promise<AudioBuffer>): Promise<AudioBuffer> {
  let audio: AudioBuffer
  try {
    audio = await decode(bytes.slice(0))
  } catch {
    throw new BreakLoadError("That file isn't audio we can read. Try a WAV, AIFF or MP3.")
  }
  if (audio.duration > MAX_SECONDS) throw new BreakLoadError("That's longer than a break. Try a file under 30 seconds.")
  if (audio.duration < MIN_SECONDS) throw new BreakLoadError('That file is too short to be a break.')
  return audio
}

/** Reads and decodes a dropped break file, keeping its original bytes for saving. */
export async function decodeBreakFile(file: File, decode: (buf: ArrayBuffer) => Promise<AudioBuffer>): Promise<{ audio: AudioBuffer; bytes: ArrayBuffer }> {
  if (file.size > MAX_BYTES) throw new BreakLoadError('That file is too big. Try a break under 50 MB.')
  const bytes = await file.arrayBuffer()
  return { audio: await decodeBreakBytes(bytes, decode), bytes }
}

/** All channels averaged into one. */
export function mono(buffer: AudioBuffer): Float32Array {
  const n = buffer.numberOfChannels
  if (n === 1) return buffer.getChannelData(0)
  const out = new Float32Array(buffer.length)
  for (let c = 0; c < n; c++) {
    const ch = buffer.getChannelData(c)
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / n
  }
  return out
}

/** Guesses the break's bar length and chops it into 16 slices, each with a best-guess drum kind. */
export async function analyseBreak(buffer: AudioBuffer, name: string, id: string): Promise<{ info: BreakInfo; slices: Slice[] }> {
  const samples = mono(buffer)
  const durationSec = Math.round(buffer.duration * 1000) / 1000
  const bars = guessBars(durationSec)
  return {
    info: { name, durationSec, bars, originalTempo: originalTempo(durationSec, bars), id },
    slices: kindsFor(chopEqual(durationSec, 16), samples, buffer.sampleRate, durationSec / (bars * 4)),
  }
}

/** Adds a drum kind to each span by listening to its start against the rest of the break. beatSec helps settle close calls. */
export function kindsFor(spans: Array<{ start: number; end: number }>, samples: Float32Array, sampleRate: number, beatSec?: number): Slice[] {
  const kinds = classifyBreak(spans, samples, sampleRate, beatSec)
  return spans.map((s, i) => ({ ...s, kind: kinds[i] }))
}

/** "amen-brother_break.wav" → "AMEN BROTHER BREAK" */
export function breakNameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').trim()
  return base ? base.toUpperCase() : 'BREAK'
}
