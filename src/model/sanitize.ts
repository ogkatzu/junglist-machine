import type { BreakInfo, ChopMode, Slice, SliceKind } from './breakInfo'
import { originalTempo } from './breakInfo'
import { emptyStep, STEPS_PER_BAR, type GrooveId, type Pattern, type PatternBars, type PatternId, type Roll, type Step } from './pattern'
import { clampTempo, createSong, type NoteName, type ScaleName, type Song } from './song'

const MAX_SLICES = 64
const NAME_MAX = 32
const KINDS: SliceKind[] = ['k', 's', 'h', 'g', 'c']
const CHOPS: ChopMode[] = [8, 16, 32, 'hits']
const BARS: PatternBars[] = [1, 2, 4]
const BREAK_BARS = [1, 2, 4, 8]
const PRESETS: GrooveId[] = ['amen', 'two-step', 'half', 'think', 'chop', 'ghost', 'sparse', 'fill']
const NOTES: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SCALES: ScaleName[] = ['natural-minor', 'dorian', 'major']
const IDS: PatternId[] = ['A', 'B', 'C']

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback)

function breakFrom(v: unknown): BreakInfo | null {
  if (!isRec(v) || typeof v.name !== 'string' || !num(v.durationSec) || v.durationSec <= 0) return null
  const bars = oneOf(v.bars, BREAK_BARS, 4)
  const info: BreakInfo = {
    name: v.name.slice(0, 64),
    durationSec: v.durationSec,
    bars,
    originalTempo: num(v.originalTempo) ? v.originalTempo : originalTempo(v.durationSec, bars),
  }
  if (typeof v.id === 'string') info.id = v.id
  return info
}

/** null when a slice has no usable times: indices into the list would shift if it were dropped */
function sliceFrom(v: unknown): Slice | null {
  if (!isRec(v) || !num(v.start) || !num(v.end) || v.end <= v.start) return null
  const s: Slice = { start: v.start, end: v.end, kind: oneOf(v.kind, KINDS, 's') }
  if (v.manual === true) s.manual = true
  return s
}

function stepFrom(v: unknown, sliceCount: number): Step {
  const d = emptyStep()
  if (!isRec(v)) return d
  const slice = num(v.slice) && Number.isInteger(v.slice) && v.slice >= 0 && v.slice < sliceCount ? v.slice : null
  return {
    slice,
    pitch: num(v.pitch) ? clamp(Math.round(v.pitch), -12, 12) : d.pitch,
    volume: num(v.volume) ? clamp(v.volume, 0, 1) : d.volume,
    length: num(v.length) ? clamp(v.length, 0.1, 1) : d.length,
    reverse: v.reverse === true,
    muted: v.muted === true,
    roll: (num(v.roll) ? clamp(Math.round(v.roll), 1, 4) : 1) as Roll,
  }
}

function patternFrom(v: unknown, sliceCount: number): Pattern {
  const p = isRec(v) ? v : {}
  const bars = oneOf(p.bars, BARS, 2)
  const given = Array.isArray(p.steps) ? p.steps.slice(0, bars * STEPS_PER_BAR) : []
  const steps = Array.from({ length: bars * STEPS_PER_BAR }, (_, i) => stepFrom(given[i], sliceCount))
  const out: Pattern = { bars, steps }
  if (PRESETS.includes(p.preset as GrooveId)) out.preset = p.preset as GrooveId
  return out
}

/**
 * A song read from storage or a file, checked field by field. Wrong or out-of-range values
 * become safe defaults; a song that cannot be made sense of is refused with null.
 */
export function sanitizeSong(raw: unknown): Song | null {
  if (!isRec(raw) || raw.version !== 1 || !isRec(raw.patterns)) return null
  if (raw.slices !== undefined && (!Array.isArray(raw.slices) || raw.slices.length > MAX_SLICES)) return null
  const d = createSong()
  const brk = breakFrom(raw.break)
  const sliceList = brk && Array.isArray(raw.slices) ? raw.slices.map(sliceFrom) : []
  if (sliceList.some((s) => s === null)) return null
  const slices = sliceList as Slice[]
  const patterns = raw.patterns
  const key = isRec(raw.key) ? raw.key : {}
  return {
    version: 1,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, NAME_MAX) : d.name,
    tempo: num(raw.tempo) ? clampTempo(raw.tempo) : d.tempo,
    swing: num(raw.swing) ? Math.round(clamp(raw.swing, 0, 0.3) * 100) / 100 : d.swing,
    key: { root: oneOf(key.root, NOTES, d.key.root), scale: oneOf(key.scale, SCALES, d.key.scale) },
    break: brk,
    chop: oneOf(raw.chop, CHOPS, 16),
    slices,
    patterns: { A: patternFrom(patterns.A, slices.length), B: patternFrom(patterns.B, slices.length), C: patternFrom(patterns.C, slices.length) },
    current: oneOf(raw.current, IDS, 'A'),
  }
}

/** The SHA-256 of a file's bytes, as lowercase hex: the same file gets the same id on any computer. */
export async function audioId(bytes: ArrayBuffer): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
}
