import { ARRANGE_BARS, emptyArrangement, SECTION_NAMES, type Arrangement, type SectionName, type Slot } from './arrangement'
import type { BreakInfo, ChopMode, Slice, SliceKind } from './breakInfo'
import { originalTempo } from './breakInfo'
import {
  addBassNote,
  BASS_ROWS,
  defaultBass,
  defaultMix,
  emptyBassPattern,
  LANES,
  resizeBassNote,
  type Bass,
  type BassPattern,
  type BassSound,
  type BassValues,
  isSampleId,
  SAMPLE_START,
  SUB_808,
  SUB_808_START,
  type Lane,
  type LaneMix,
  type LineId,
} from './bass'
import { FINE_MAX, HOME_DEFAULT, FINE_STEP, HOME_MAX, HOME_MIN, NAME_MAX as BASS_NAME_MAX, type BassRecord } from './bassLibrary'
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
const LINES: LineId[] = ['roller', 'half', 'offbeat', 'drift']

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

const int = (v: unknown): v is number => num(v) && Number.isInteger(v)
const unit = (v: unknown, fallback: number) => (num(v) ? Math.round(clamp(v, 0, 1) * 100) / 100 : fallback)

/** Notes are added in start order through the editing rules, so the result is a clean mono line. */
function bassPatternFrom(v: unknown): BassPattern {
  if (!isRec(v)) return emptyBassPattern()
  let p = emptyBassPattern(oneOf(v.bars, BARS, 2))
  const notes = (Array.isArray(v.notes) ? v.notes : [])
    .filter((n): n is Rec => isRec(n) && int(n.start) && num(n.length) && num(n.row) && n.row >= 0 && n.row < BASS_ROWS)
    .sort((x, y) => (x.start as number) - (y.start as number))
  for (const n of notes) {
    const start = n.start as number
    const next = addBassNote(p, start, Math.floor(n.row as number))
    if (next === p) continue
    const i = next.notes.findIndex((x) => x.start === start)
    p = resizeBassNote(next, i, n.length as number)
    if (n.slide === true) p.notes[i] = { ...p.notes[i], slide: true }
  }
  if (LINES.includes(v.line as LineId)) p.line = v.line as LineId
  return p
}

/**
 * A v0.8 sound has `preset` and no `id`: it was always the 808 SUB, and its GLIDE (0..0.23 s range)
 * is rescaled to the new 0..0.38 s range so the seconds stay the same. The first v0.8 build had reese
 * presets with MIX and TONE: those fall back to the 808's GRIT and TAIL.
 */
function bassSoundFrom(sound: Rec): BassSound {
  const d = SUB_808_START
  const legacy = 'preset' in sound && !('id' in sound)
  const id = legacy ? SUB_808 : typeof sound.id === 'string' && isSampleId(sound.id) ? sound.id : SUB_808
  return {
    id,
    grit: unit(sound.grit, d.grit),
    filter: unit(sound.filter, d.filter),
    tail: unit(sound.tail, d.tail),
    glide: legacy ? (num(sound.glide) ? Math.round(clamp((0.23 * clamp(sound.glide, 0, 1)) / 0.38, 0, 1) * 100) / 100 : d.glide) : unit(sound.glide, d.glide),
    loop: sound.loop === true,
  }
}

/** A bass sample's name, home note and tuning from untrusted data. An unusable name comes back as ''. */
export function sanitizeBassTuning(raw: Record<string, unknown>): { name: string; home: number; fine: number } {
  return {
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, BASS_NAME_MAX).trim() : '',
    home: num(raw.home) ? clamp(Math.round(raw.home), HOME_MIN, HOME_MAX) : HOME_DEFAULT,
    fine: num(raw.fine) ? clamp(Math.round(raw.fine / FINE_STEP) * FINE_STEP, -FINE_MAX, FINE_MAX) || 0 : 0,
  }
}

/** A library record read from IndexedDB: anything damaged is dropped, anything missing gets a safe value. */
export function sanitizeBassRecord(raw: unknown): BassRecord | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || !isSampleId(raw.id)) return null
  const { name, home, fine } = sanitizeBassTuning(raw)
  if (!name) return null
  const last = isRec(raw.last) ? raw.last : {}
  const d = SAMPLE_START
  const values: BassValues = {
    grit: unit(last.grit, d.grit),
    filter: unit(last.filter, d.filter),
    tail: unit(last.tail, d.tail),
    glide: unit(last.glide, d.glide),
    loop: last.loop === true,
  }
  return {
    id: raw.id,
    name,
    home,
    fine,
    last: values,
    addedAt: num(raw.addedAt) ? raw.addedAt : 0,
  }
}

function bassFrom(v: unknown): Bass {
  const d = defaultBass()
  if (!isRec(v)) return d
  const sound = isRec(v.sound) ? v.sound : {}
  const patterns = isRec(v.patterns) ? v.patterns : {}
  return {
    sound: bassSoundFrom(sound),
    patterns: { A: bassPatternFrom(patterns.A), B: bassPatternFrom(patterns.B), C: bassPatternFrom(patterns.C) },
    current: oneOf(v.current, IDS, 'A'),
  }
}

function mixFrom(v: unknown): Record<Lane, LaneMix> {
  const d = defaultMix()
  if (!isRec(v)) return d
  for (const lane of LANES) {
    const m = v[lane]
    if (!isRec(m)) continue
    d[lane] = { volume: unit(m.volume, d[lane].volume), mute: m.mute === true, solo: m.solo === true }
  }
  return d
}

function slotsFrom(v: unknown, d: (Slot | null)[]): (Slot | null)[] {
  const given = Array.isArray(v) ? v : []
  return d.map((_, i): Slot | null => {
    const s = given[i]
    return isRec(s) && IDS.includes(s.pattern as PatternId) && int(s.bar) && s.bar >= 0 && s.bar < 4
      ? { pattern: s.pattern as PatternId, bar: s.bar }
      : null
  })
}

function arrangementFrom(v: unknown): Arrangement {
  const d = emptyArrangement()
  if (!isRec(v)) return d
  const slots = slotsFrom(v.slots, d.slots)
  const bass = slotsFrom(v.bass, d.bass)
  const seen = new Set<number>()
  const sections = (Array.isArray(v.sections) ? v.sections : [])
    .filter((s): s is { bar: number; name: SectionName } => {
      if (!isRec(s) || !num(s.bar) || !Number.isInteger(s.bar) || s.bar < 0 || s.bar >= ARRANGE_BARS) return false
      if (!SECTION_NAMES.includes(s.name as SectionName) || seen.has(s.bar)) return false
      seen.add(s.bar)
      return true
    })
    .map((s) => ({ bar: s.bar, name: s.name }))
    .sort((x, y) => x.bar - y.bar)
  const l = isRec(v.loop) ? v.loop : null
  const loop =
    l && num(l.start) && num(l.end) && Number.isInteger(l.start) && Number.isInteger(l.end) && l.start >= 0 && l.end <= ARRANGE_BARS && l.end > l.start
      ? { start: l.start, end: l.end, on: l.on === true }
      : null
  return { slots, bass, sections, loop }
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
    arrangement: arrangementFrom(raw.arrangement),
    bass: bassFrom(raw.bass),
    mix: mixFrom(raw.mix),
  }
}

/** The SHA-256 of a file's bytes, as lowercase hex: the same file gets the same id on any computer. */
export async function audioId(bytes: ArrayBuffer): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
}
