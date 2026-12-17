export type ChopMode = 8 | 16 | 32 | 'hits'
/** kick, snare, hat, ghost, crash */
export type SliceKind = 'k' | 's' | 'h' | 'g' | 'c'

/** A piece of the break, in seconds from its start. */
export interface Slice {
  start: number
  end: number
  kind: SliceKind
  /** set when the user picked the drum with a DRUM key; kept across a re-chop */
  manual?: true
}

export interface BreakInfo {
  name: string
  durationSec: number
  bars: number
  originalTempo: number
  /** SHA-256 of the break's file bytes (see audioId); older breaks without one are told apart by name and length */
  id?: string
}

type Span = { start: number; end: number }

const MAX_SLICES = 32
const LEAD_IN_SEC = 0.12
const BAR_CHOICES = [1, 2, 4, 8] as const

/** Tempo the break was played at, given its length in bars (4 beats per bar). */
export function originalTempo(durationSec: number, bars: number): number {
  return Math.round(((bars * 4 * 60) / durationSec) * 10) / 10
}

/** The bar count whose tempo is nearest 140 BPM, among those between 70 and 200; else 4. */
export function guessBars(durationSec: number): 1 | 2 | 4 | 8 {
  let best: 1 | 2 | 4 | 8 = 4
  let bestDist = Infinity
  for (const bars of BAR_CHOICES) {
    const tempo = (bars * 240) / durationSec
    if (tempo < 70 || tempo > 200) continue
    const d = Math.abs(tempo - 140)
    if (d < bestDist) {
      best = bars
      bestDist = d
    }
  }
  return best
}

export function chopEqual(durationSec: number, n: number): Span[] {
  const len = durationSec / n
  return Array.from({ length: n }, (_, i) => ({
    start: i * len,
    end: i === n - 1 ? durationSec : (i + 1) * len,
  }))
}

function spansFromStarts(starts: number[], durationSec: number): Span[] {
  return starts.map((start, i) => ({ start, end: i + 1 < starts.length ? starts[i + 1] : durationSec }))
}

/** Slices that begin at each hit. The first slice always starts at 0. */
export function slicesFromOnsets(onsets: number[], durationSec: number): Span[] {
  const sorted = [...new Set(onsets)].filter((t) => t >= 0 && t < durationSec).sort((a, b) => a - b)
  if (sorted.length < 4) return chopEqual(durationSec, 16)
  // a hit right at the start becomes slice 1; a hit after a lead-in gets its own slice
  let starts = sorted[0] < LEAD_IN_SEC ? [0, ...sorted.slice(1)] : [0, ...sorted]
  if (starts.length > MAX_SLICES) {
    // keep the hits with the widest gap before them: those are the clearest separate hits
    const ranked = starts
      .slice(1)
      .map((t, i) => ({ t, gap: t - starts[i] }))
      .sort((a, b) => b.gap - a.gap)
      .slice(0, MAX_SLICES - 1)
      .map((x) => x.t)
      .sort((a, b) => a - b)
    starts = [0, ...ranked]
  }
  return spansFromStarts(starts, durationSec)
}

/**
 * Moves the boundary between slices[boundary - 1] and slices[boundary] to timeSec,
 * keeping both neighbours at least minLenSec long.
 */
export function moveMarker<T extends Span>(slices: T[], boundary: number, timeSec: number, minLenSec = 0.01): T[] {
  if (boundary < 1 || boundary >= slices.length) return slices
  const left = slices[boundary - 1]
  const right = slices[boundary]
  const t = Math.min(right.end - minLenSec, Math.max(left.start + minLenSec, timeSec))
  return slices.map((s, i) => (i === boundary - 1 ? { ...s, end: t } : i === boundary ? { ...s, start: t } : s))
}

/** Maps a slice index to the same place in the break after re-chopping. */
export function remapSliceIndex(index: number, oldCount: number, newCount: number): number {
  if (newCount <= 0 || oldCount <= 0) return 0
  return Math.min(newCount - 1, Math.max(0, Math.floor((index * newCount) / oldCount)))
}
