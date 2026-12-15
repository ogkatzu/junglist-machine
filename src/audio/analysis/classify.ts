import type { SliceKind } from '../../model/breakInfo'

/** True when the slice stays above 30% of its own peak for longer than sec. */
function ringsLongerThan(samples: Float32Array, sampleRate: number, sec: number): boolean {
  const win = Math.max(1, Math.round(0.01 * sampleRate))
  let peak = 0
  for (const v of samples) peak = Math.max(peak, Math.abs(v))
  if (peak === 0) return false
  let lastLoud = 0
  for (let at = 0; at < samples.length; at += win) {
    let m = 0
    for (let i = at; i < Math.min(samples.length, at + win); i++) m = Math.max(m, Math.abs(samples[i]))
    if (m >= 0.3 * peak) lastLoud = at + win
  }
  return lastLoud / sampleRate > sec
}

const ATTACK_SEC = 0.04
const BASS_HZ = 150
const BODY_HZ = 3000
const TOP_HZ = 6000

/** Two cascaded one-pole low-passes over the whole signal (12 dB/octave). */
function lowPass(x: Float32Array, sampleRate: number, cutoffHz: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * cutoffHz) / sampleRate)
  const out = new Float32Array(x.length)
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    y1 += a * (x[i] - y1)
    y2 += a * (y1 - y2)
    out[i] = y2
  }
  return out
}

/** Mean square of x[from, to), clipped to the signal. */
function power(x: Float32Array, from: number, to: number): number {
  const a = Math.max(0, from)
  const b = Math.min(x.length, to)
  let e = 0
  for (let i = a; i < b; i++) e += x[i] * x[i]
  return b > a ? e / (b - a) : 0
}

/** True when the beat position t (in beats) is within a fifth of a beat of one of `beats` (0-3 in the bar). */
function onBeat(t: number, beats: number[]): boolean {
  const nearest = Math.round(t)
  return Math.abs(t - nearest) < 0.2 && beats.includes(((nearest % 4) + 4) % 4)
}

/**
 * Best guess at what drum each slice starts with, judged against the rest of the break.
 * At each slice start it measures how much the bass (<150 Hz), the body (150 Hz-3 kHz) and
 * the top (>6 kHz) jump compared with the moment just before, so a cymbal that rings
 * through every hit does not count. Kicks jump in the bass, snares in the body and the top,
 * hats only in the top. With beatSec it also leans on where the slice falls: kicks on
 * beats 1 and 3, snares on 2 and 4.
 */
export function classifyBreak(spans: Array<{ start: number; end: number }>, samples: Float32Array, sampleRate: number, beatSec?: number): SliceKind[] {
  const lowBass = lowPass(samples, sampleRate, BASS_HZ)
  const lowBody = lowPass(samples, sampleRate, BODY_HZ)
  const lowTop = lowPass(samples, sampleRate, TOP_HZ)
  const bass = lowBass
  const body = lowBody.map((v, i) => v - lowBass[i])
  const top = samples.map((v, i) => v - lowTop[i])
  const w = Math.max(1, Math.round(ATTACK_SEC * sampleRate))
  const rise = (x: Float32Array, at: number) => Math.max(0, power(x, at, at + w) - power(x, at - w, at))
  const jumps = spans.map((s) => {
    const at = Math.floor(s.start * sampleRate)
    return { bass: rise(bass, at), body: rise(body, at), top: rise(top, at), at }
  })
  const all = Math.max(0, ...jumps.map((j) => j.bass + j.body + j.top))
  if (all === 0) return spans.map(() => 'g')
  // each band against its own loudest jump, but never against a band the break barely uses
  const floor = 0.1 * all
  const most = (k: 'bass' | 'body' | 'top') => Math.max(floor, ...jumps.map((j) => j[k]))
  const [mb, mm, mt] = [most('bass'), most('body'), most('top')]
  const brightness = jumps.map((j) => j.top / (j.body || 1e-12))
  const kinds = spans.map((s, i): SliceKind => {
    const j = jumps[i]
    const beat = beatSec ? s.start / beatSec : null
    const kickBeat = beat !== null && onBeat(beat, [0, 2])
    const snareBeat = beat !== null && onBeat(beat, [1, 3])
    const tb = j.top / (j.body || 1e-12) // a snare's crack is bright for its body; a kick's is dull
    const bb = j.bass / (j.body || 1e-12)
    if (j.top >= j.body && j.top / mt >= 0.3) {
      const slice = samples.subarray(j.at, Math.floor(s.end * sampleRate))
      if (ringsLongerThan(slice, sampleRate, 0.4)) return 'c'
    }
    // a real hit jumps in the body; a pure low thump with no body still counts as a kick
    const hit = Math.max(j.body / mm, j.bass / mb >= 0.5 ? 1 : 0)
    if (hit >= (kickBeat || snareBeat ? 0.12 : 0.15)) {
      if (bb >= 0.5) return 'k'
      // where the hit falls settles the close calls: beats 1 and 3 lean kick, 2 and 4 snare
      if (kickBeat) return bb >= 0.1 && tb < 0.35 ? 'k' : 's'
      if (snareBeat) return bb >= 0.1 && tb < 0.05 ? 'k' : 's'
      return tb < 0.07 || (bb >= 0.1 && tb < 0.1) || (bb >= 0.2 && tb < 0.25) ? 'k' : 's'
    }
    if (j.body / mm >= 0.04 && tb < 0.5) return 'g'
    return j.top / mt >= 0.05 ? 'h' : 'g'
  })
  if (beatSec && !kinds.includes('k')) {
    // no kick found (a break with its bass cut): the hits on beats 1 and 3 that are clearly
    // duller than the snares on 2 and 4 are the kicks
    const at = (beats: number[]) => kinds.flatMap((k, i) => (k === 's' && onBeat(spans[i].start / beatSec, beats) ? [i] : []))
    const snares = at([1, 3]).map((i) => brightness[i]).sort((a, b) => a - b)
    if (snares.length) {
      const typical = snares[Math.floor(snares.length / 2)]
      for (const i of at([0, 2])) if (brightness[i] < 0.7 * typical) kinds[i] = 'k'
    }
  }
  return kinds
}
