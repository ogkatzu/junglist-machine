import { chopEqual, guessBars, originalTempo, type BreakInfo, type Slice } from '../model/breakInfo'
import { classifyBreak } from './analysis/classify'

/** A load failure; the message is shown to the user as is. */
export class BreakLoadError extends Error {}

const MAX_BYTES = 50 * 1024 * 1024
/** breaks are seconds long; a whole song would be sped up to a squeal and eat memory */
const MAX_SECONDS = 30
const MIN_SECONDS = 0.05

export async function decodeBreakFile(file: File, decode: (buf: ArrayBuffer) => Promise<AudioBuffer>): Promise<AudioBuffer> {
  if (file.size > MAX_BYTES) throw new BreakLoadError('That file is too big. Try a break under 50 MB.')
  let audio: AudioBuffer
  try {
    audio = await decode(await file.arrayBuffer())
  } catch {
    throw new BreakLoadError("That file isn't audio we can read. Try a WAV, AIFF or MP3.")
  }
  if (audio.duration > MAX_SECONDS) throw new BreakLoadError("That's longer than a break. Try a file under 30 seconds.")
  if (audio.duration < MIN_SECONDS) throw new BreakLoadError('That file is too short to be a break.')
  return audio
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
export async function analyseBreak(buffer: AudioBuffer, name: string): Promise<{ info: BreakInfo; slices: Slice[] }> {
  const samples = mono(buffer)
  const durationSec = Math.round(buffer.duration * 1000) / 1000
  const bars = guessBars(durationSec)
  return {
    info: { name, durationSec, bars, originalTempo: originalTempo(durationSec, bars), id: breakId(samples) },
    slices: kindsFor(chopEqual(durationSec, 16), samples, buffer.sampleRate, durationSec / (bars * 4)),
  }
}

/** A short id from the audio itself (FNV-1a over every 64th sample and the length), so two files with the same name and length stay apart. */
export function breakId(samples: Float32Array): string {
  const bits = new Uint32Array(samples.buffer, samples.byteOffset, samples.length)
  let h = 0x811c9dc5 ^ samples.length
  for (let i = 0; i < bits.length; i += 64) {
    h ^= bits[i]
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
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
