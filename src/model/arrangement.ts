import type { Lane } from './bass'
import { STEPS_PER_BAR, type PatternBars, type PatternId } from './pattern'

/** How many bars the arrangement holds: about 3 minutes at 170 BPM. */
export const ARRANGE_BARS = 128
export type SectionName = 'intro' | 'drop' | 'breakdown' | 'outro'
export const SECTION_NAMES: SectionName[] = ['intro', 'drop', 'breakdown', 'outro']

/** One bar of the song: which pattern, and which of its bars (A3 is { pattern: 'A', bar: 2 }). */
export interface Slot {
  pattern: PatternId
  bar: number
}

export interface Arrangement {
  /** the break row: ARRANGE_BARS long; null is a silent bar */
  slots: (Slot | null)[]
  /** the bass row, same shape; its slots name bass patterns */
  bass: (Slot | null)[]
  /** sorted by bar, at most one per bar; a section runs until the next one */
  sections: { bar: number; name: SectionName }[]
  /** bars, end exclusive */
  loop: { start: number; end: number; on: boolean } | null
}

export function emptyArrangement(): Arrangement {
  const row = () => Array.from({ length: ARRANGE_BARS }, (): Slot | null => null)
  return { slots: row(), bass: row(), sections: [], loop: null }
}

const clampBar = (bar: number) => Math.min(ARRANGE_BARS - 1, Math.max(0, Math.floor(bar)))
const sameSlot = (a: Slot | null, b: Slot | null) => a === b || (!!a && !!b && a.pattern === b.pattern && a.bar === b.bar)

const LANE_KEY = { break: 'slots', bass: 'bass' } as const

/** One lane's row of slots: BREAK is `slots`, BASS is `bass`. */
export function laneSlots(a: Arrangement, lane: Lane): (Slot | null)[] {
  return a[LANE_KEY[lane]]
}

/** Writes a lane's slots from `from`; returns `a` itself when nothing would change. */
function writeSlots(a: Arrangement, from: number, next: (Slot | null)[], lane: Lane): Arrangement {
  const row = laneSlots(a, lane)
  if (next.every((s, i) => sameSlot(row[from + i], s))) return a
  const slots = row.slice()
  next.forEach((s, i) => (slots[from + i] = s))
  return { ...a, [LANE_KEY[lane]]: slots }
}

/**
 * Paints from..to (inclusive, either order), rounded up to whole patterns of `bars` and cut at the
 * last bar. The pattern's bars repeat: A1 A2 A1 A2.
 */
export function paintBars(
  a: Arrangement,
  from: number,
  to: number,
  pattern: PatternId,
  bars: PatternBars,
  lane: Lane = 'break',
): Arrangement {
  const lo = clampBar(Math.min(from, to))
  const hi = clampBar(Math.max(from, to))
  const end = Math.min(ARRANGE_BARS, lo + Math.ceil((hi - lo + 1) / bars) * bars)
  return writeSlots(a, lo, Array.from({ length: end - lo }, (_, i) => ({ pattern, bar: i % bars })), lane)
}

export function clearBars(a: Arrangement, from: number, to: number, lane: Lane = 'break'): Arrangement {
  const lo = clampBar(Math.min(from, to))
  const hi = clampBar(Math.max(from, to))
  return writeSlots(a, lo, Array.from({ length: hi - lo + 1 }, () => null), lane)
}

export function setSection(a: Arrangement, bar: number, name: SectionName | null): Arrangement {
  if (!Number.isInteger(bar) || bar < 0 || bar >= ARRANGE_BARS) return a
  const old = a.sections.find((s) => s.bar === bar)?.name ?? null
  if (old === name) return a
  const rest = a.sections.filter((s) => s.bar !== bar)
  const sections = name ? [...rest, { bar, name }].sort((x, y) => x.bar - y.bar) : rest
  return { ...a, sections }
}

/** INTRO → DROP → BREAKDOWN → OUTRO → none → INTRO */
export function nextSection(name: SectionName | null): SectionName | null {
  if (name === null) return SECTION_NAMES[0]
  return SECTION_NAMES[SECTION_NAMES.indexOf(name) + 1] ?? null
}

/** Sets the loop range (any order, clamped, end exclusive), keeping whether it is on. */
export function setLoop(a: Arrangement, start: number, end: number): Arrangement {
  const lo = Math.max(0, Math.min(ARRANGE_BARS, Math.floor(Math.min(start, end))))
  const hi = Math.max(0, Math.min(ARRANGE_BARS, Math.floor(Math.max(start, end))))
  if (hi <= lo) return a
  if (a.loop && a.loop.start === lo && a.loop.end === hi) return a
  return { ...a, loop: { start: lo, end: hi, on: a.loop?.on ?? false } }
}

export function toggleLoop(a: Arrangement): Arrangement {
  return a.loop ? { ...a, loop: { ...a.loop, on: !a.loop.on } } : a
}

/** Index of the last bar painted on either row, or -1 when nothing is painted. */
export function lastPaintedBar(a: Arrangement): number {
  for (let i = ARRANGE_BARS - 1; i >= 0; i--) if (a.slots[i] || a.bass[i]) return i
  return -1
}

/** The bar START begins on: the loop start when the loop is on, else bar 1; null when there is nothing to play. */
export function firstBar(a: Arrangement): number | null {
  if (a.loop?.on) return a.loop.start
  return lastPaintedBar(a) >= 0 ? 0 : null
}

/**
 * The bar after `bar`, read from the arrangement as it is now: inside a loop that is on it wraps to the
 * loop start (and a loop turned on elsewhere is entered at its start); otherwise it carries on until the
 * last painted bar, then null (the song has ended).
 */
export function nextBar(a: Arrangement, bar: number): number | null {
  if (a.loop?.on) return bar + 1 >= a.loop.end || bar < a.loop.start ? a.loop.start : bar + 1
  return bar + 1 <= lastPaintedBar(a) ? bar + 1 : null
}

/** The pattern step a slot plays: its bar of the pattern, wrapped if the pattern got shorter. */
export function slotStep(slot: Slot, patternBars: PatternBars, step: number): number {
  return (slot.bar % patternBars) * STEPS_PER_BAR + step
}
