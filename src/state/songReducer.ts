import { moveMarker, originalTempo, type BreakInfo, type ChopMode, type Slice, type SliceKind } from '../model/breakInfo'
import {
  emptyPattern,
  emptyStep,
  originalOrderPattern,
  remapPattern,
  setPatternBars,
  updateStep,
  type Pattern,
  type PatternBars,
  type PatternId,
  type Step,
} from '../model/pattern'
import { clampTempo, type Song } from '../model/song'
import { mulberry32, vary } from '../model/vary'
import { clearBars, paintBars, setLoop, setSection, toggleLoop, type Arrangement, type SectionName } from '../model/arrangement'
import { initHistory, push, redo, undo, type History } from './history'
import {
  addBassNote,
  deleteBassNote,
  resizeBassNote,
  setBassBars,
  toggleBassSlide,
  type BassPattern,
  type BassSound,
  type BassSoundId,
  type Lane,
  type LaneMix,
  type LineId,
} from '../model/bass'
import { BASS_SOUNDS, linePattern } from '../model/bassPresets'
import { dealGroove, fillGroove, type GrooveId } from '../model/grooves'

export type SongAction =
  | { type: 'loadBreak'; info: BreakInfo; slices: Slice[] }
  | { type: 'ejectBreak' }
  | { type: 'setChop'; chop: ChopMode; slices: Slice[] }
  | { type: 'setBreakBars'; bars: number }
  | { type: 'moveMarker'; boundary: number; time: number }
  | { type: 'setSliceKind'; index: number; kind: SliceKind }
  | { type: 'setStep'; index: number; patch: Partial<Step> }
  | { type: 'clearStep'; index: number }
  | { type: 'setPattern'; id: PatternId }
  | { type: 'setBars'; bars: PatternBars }
  | { type: 'vary'; seed: number }
  | { type: 'groove'; id: GrooveId; seed: number }
  | { type: 'setTempo'; bpm: number }
  | { type: 'setSwing'; swing: number }
  | { type: 'rename'; name: string }
  /** one press or drag on the arrangement, painting the current pattern */
  | { type: 'paintBars'; from: number; to: number }
  | { type: 'clearBars'; from: number; to: number }
  | { type: 'setSection'; bar: number; name: SectionName | null }
  | { type: 'setLoop'; start: number; end: number }
  | { type: 'toggleLoop' }
  /** bass: notes on the current bass pattern */
  | { type: 'addBassNote'; start: number; row: number }
  | { type: 'resizeBassNote'; index: number; length: number }
  | { type: 'deleteBassNote'; index: number }
  | { type: 'toggleBassSlide'; index: number }
  | { type: 'setBassPattern'; id: PatternId }
  | { type: 'setBassBars'; bars: PatternBars }
  | { type: 'bassLine'; id: LineId }
  /** loads the preset's MIX, TONE and GLIDE; also RESET */
  | { type: 'bassSound'; id: BassSoundId }
  | { type: 'setBassSound'; patch: Partial<Pick<BassSound, 'grit' | 'tail' | 'glide'>> }
  /** one press or drag on the BASS row, painting the current bass pattern */
  | { type: 'paintBassBars'; from: number; to: number }
  | { type: 'clearBassBars'; from: number; to: number }
  | { type: 'setLaneMix'; lane: Lane; patch: Partial<LaneMix> }
  /** opens another song: replaces the present and starts undo history afresh */
  | { type: 'reset'; song: Song }
  | { type: 'undo' }
  | { type: 'redo' }

const HAND_SET_TOLERANCE_SEC = 0.02
export const NAME_MAX = 32

const withArrangement = (s: Song, arrangement: Arrangement): Song => (arrangement === s.arrangement ? s : { ...s, arrangement })

const withCurrent = (s: Song, f: (p: Pattern) => Pattern): Song => {
  const next = f(s.patterns[s.current])
  return next === s.patterns[s.current] ? s : { ...s, patterns: { ...s.patterns, [s.current]: next } }
}

const withBass = (s: Song, f: (p: BassPattern) => BassPattern): Song => {
  const cur = s.bass.patterns[s.bass.current]
  const next = f(cur)
  return next === cur ? s : { ...s, bass: { ...s.bass, patterns: { ...s.bass.patterns, [s.bass.current]: next } } }
}

const unit = (v: number | undefined, fallback: number) =>
  v === undefined || !Number.isFinite(v) ? fallback : Math.round(Math.min(1, Math.max(0, v)) * 100) / 100

const withSound = (s: Song, sound: BassSound): Song => {
  const o = s.bass.sound
  const same = o.preset === sound.preset && o.grit === sound.grit && o.tail === sound.tail && o.glide === sound.glide
  return same ? s : { ...s, bass: { ...s.bass, sound } }
}

const mapPatterns = (s: Song, f: (p: Pattern) => Pattern): Song => ({
  ...s,
  patterns: { A: f(s.patterns.A), B: f(s.patterns.B), C: f(s.patterns.C) },
})

/** Applies one edit to the song. Returns the same object when nothing changes. */
export function applySongAction(s: Song, a: SongAction): Song {
  switch (a.type) {
    case 'loadBreak': {
      const A = originalOrderPattern(2, a.slices.map((x) => x.start), a.info.durationSec, a.info.bars)
      return { ...s, break: a.info, chop: 16, slices: a.slices, patterns: { A, B: emptyPattern(2), C: emptyPattern(2) }, current: 'A' }
    }
    case 'ejectBreak':
      return s.break === null ? s : { ...s, break: null, slices: [] }
    case 'setChop': {
      const old = s.slices.length
      const remapped = old > 0 ? mapPatterns(s, (p) => remapPattern(p, old, a.slices.length)) : s
      // a drum the user set by hand stays on the new slice that starts where it did
      const hand = s.slices.filter((x) => x.manual)
      const slices = a.slices.map((x): Slice => {
        const kept = hand.find((o) => Math.abs(o.start - x.start) <= HAND_SET_TOLERANCE_SEC)
        return kept ? { ...x, kind: kept.kind, manual: true } : x
      })
      return { ...remapped, chop: a.chop, slices }
    }
    case 'setBreakBars': {
      if (!s.break || s.break.bars === a.bars) return s
      const next = { ...s, break: { ...s.break, bars: a.bars, originalTempo: originalTempo(s.break.durationSec, a.bars) } }
      // the break-in-order groove was laid out for the old guess: refit it, unless it has been edited
      const starts = s.slices.map((x) => x.start)
      const A = s.patterns.A
      const untouched = JSON.stringify(A.steps) === JSON.stringify(originalOrderPattern(A.bars, starts, s.break.durationSec, s.break.bars).steps)
      if (!untouched) return next
      return { ...next, patterns: { ...s.patterns, A: { ...A, steps: originalOrderPattern(A.bars, starts, s.break.durationSec, a.bars).steps } } }
    }
    case 'moveMarker':
      return { ...s, slices: moveMarker(s.slices, a.boundary, a.time) }
    case 'setSliceKind': {
      const old = s.slices[a.index]
      if (!old || (old.kind === a.kind && old.manual)) return s
      const slices = s.slices.map((x, i): Slice => (i === a.index ? { ...x, kind: a.kind, manual: true } : x))
      const brk = s.break
      // a groove still exactly as first laid is laid again, so the new drum is heard at once
      const refit = (p: Pattern): Pattern => {
        if (!brk || !p.preset) return p
        const was = fillGroove(p.preset, s.slices, p.bars, brk)
        return JSON.stringify(was.steps) === JSON.stringify(p.steps) ? fillGroove(p.preset, slices, p.bars, brk) : p
      }
      return { ...mapPatterns(s, refit), slices }
    }
    case 'setStep':
      return withCurrent(s, (p) => updateStep(p, a.index, a.patch))
    case 'clearStep':
      return withCurrent(s, (p) => updateStep(p, a.index, emptyStep()))
    case 'setPattern':
      return s.current === a.id ? s : { ...s, current: a.id }
    case 'setBars':
      return withCurrent(s, (p) => (p.bars === a.bars ? p : setPatternBars(p, a.bars)))
    case 'vary':
      return withCurrent(s, (p) => vary(p, s.slices, mulberry32(a.seed)))
    case 'groove': {
      const brk = s.break
      if (!brk) return s
      // the lit preset deals a fresh take; any other starts from its first take
      return withCurrent(s, (p) =>
        p.preset === a.id ? dealGroove(a.id, s.slices, p.bars, brk, mulberry32(a.seed)) : fillGroove(a.id, s.slices, p.bars, brk),
      )
    }
    case 'setTempo': {
      const tempo = clampTempo(a.bpm)
      return tempo === s.tempo ? s : { ...s, tempo }
    }
    case 'setSwing': {
      const swing = Math.round(Math.min(0.3, Math.max(0, Number.isFinite(a.swing) ? a.swing : s.swing)) * 100) / 100
      return swing === s.swing ? s : { ...s, swing }
    }
    case 'paintBars':
      return withArrangement(s, paintBars(s.arrangement, a.from, a.to, s.current, s.patterns[s.current].bars))
    case 'clearBars':
      return withArrangement(s, clearBars(s.arrangement, a.from, a.to))
    case 'setSection':
      return withArrangement(s, setSection(s.arrangement, a.bar, a.name))
    case 'setLoop':
      return withArrangement(s, setLoop(s.arrangement, a.start, a.end))
    case 'toggleLoop':
      return withArrangement(s, toggleLoop(s.arrangement))
    case 'addBassNote':
      return withBass(s, (p) => addBassNote(p, a.start, a.row))
    case 'resizeBassNote':
      return withBass(s, (p) => resizeBassNote(p, a.index, a.length))
    case 'deleteBassNote':
      return withBass(s, (p) => deleteBassNote(p, a.index))
    case 'toggleBassSlide':
      return withBass(s, (p) => toggleBassSlide(p, a.index))
    case 'setBassPattern':
      return s.bass.current === a.id ? s : { ...s, bass: { ...s.bass, current: a.id } }
    case 'setBassBars':
      return withBass(s, (p) => setBassBars(p, a.bars))
    case 'bassLine':
      return withBass(s, (p) => {
        const next = linePattern(a.id, p.bars)
        return p.line === a.id && JSON.stringify(p.notes) === JSON.stringify(next.notes) ? p : next
      })
    case 'bassSound': {
      const v = BASS_SOUNDS[a.id]
      return v ? withSound(s, { preset: a.id, grit: v.grit, tail: v.tail, glide: v.glide }) : s
    }
    case 'setBassSound': {
      const o = s.bass.sound
      return withSound(s, { ...o, grit: unit(a.patch.grit, o.grit), tail: unit(a.patch.tail, o.tail), glide: unit(a.patch.glide, o.glide) })
    }
    case 'paintBassBars': {
      const id = s.bass.current
      return withArrangement(s, paintBars(s.arrangement, a.from, a.to, id, s.bass.patterns[id].bars, 'bass'))
    }
    case 'clearBassBars':
      return withArrangement(s, clearBars(s.arrangement, a.from, a.to, 'bass'))
    case 'setLaneMix': {
      const o = s.mix[a.lane]
      if (!o) return s
      const next: LaneMix = {
        volume: unit(a.patch.volume, o.volume),
        mute: a.patch.mute ?? o.mute,
        solo: a.patch.solo ?? o.solo,
      }
      if (next.volume === o.volume && next.mute === o.mute && next.solo === o.solo) return s
      return { ...s, mix: { ...s.mix, [a.lane]: next } }
    }
    case 'rename': {
      const name = a.name.trim().slice(0, NAME_MAX)
      return !name || name === s.name ? s : { ...s, name }
    }
    case 'reset':
    case 'undo':
    case 'redo':
      return s
  }
}

export function songReducer(h: History<Song>, a: SongAction): History<Song> {
  if (a.type === 'reset') return initHistory(a.song)
  if (a.type === 'undo') return undo(h)
  if (a.type === 'redo') return redo(h)
  return push(h, applySongAction(h.present, a))
}
