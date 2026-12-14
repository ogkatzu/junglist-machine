import type { SliceKind } from '../../model/breakInfo'

/** Share of the signal's energy below cutoffHz (two cascaded one-pole low-passes, 12 dB/octave). */
function energyBelow(x: Float32Array, sampleRate: number, cutoffHz: number): number {
  const a = 1 - Math.exp((-2 * Math.PI * cutoffHz) / sampleRate)
  let y1 = 0
  let y2 = 0
  let low = 0
  let all = 0
  for (const v of x) {
    y1 += a * (v - y1)
    y2 += a * (y1 - y2)
    low += y2 * y2
    all += v * v
  }
  return all > 0 ? low / all : 0
}

/**
 * Best guess at what drum a slice is, from its first 80 ms: how loud it is against the
 * loudest point of the break (ghost notes), and where its energy sits. Kicks live below
 * ~300 Hz, hats and crashes mostly above ~4 kHz, snares have a body plus noise in between.
 */
export function classifySlice(samples: Float32Array, sampleRate: number, peakOfBreak: number): SliceKind {
  const head = samples.subarray(0, Math.min(samples.length, Math.round(0.08 * sampleRate)))
  if (head.length < 2) return 'g'
  let peak = 0
  for (const v of head) peak = Math.max(peak, Math.abs(v))
  if (peak === 0 || peak < 0.25 * peakOfBreak) return 'g'
  if (energyBelow(head, sampleRate, 300) > 0.6) return 'k'
  if (energyBelow(head, sampleRate, 4000) < 0.25) return ringsLongerThan(samples, sampleRate, 0.4) ? 'c' : 'h'
  return 's'
}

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
