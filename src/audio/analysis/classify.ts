import type { SliceKind } from '../../model/breakInfo'

/**
 * Best guess at what drum a slice is, from its start: loudness against the loudest
 * point of the break, brightness (zero crossings per second) and how long it rings.
 */
export function classifySlice(samples: Float32Array, sampleRate: number, peakOfBreak: number): SliceKind {
  const head = samples.subarray(0, Math.min(samples.length, Math.round(0.08 * sampleRate)))
  if (head.length < 2) return 'g'
  let peak = 0
  let crossings = 0
  for (let i = 0; i < head.length; i++) {
    peak = Math.max(peak, Math.abs(head[i]))
    if (i > 0 && (head[i - 1] < 0) !== (head[i] < 0)) crossings++
  }
  if (peak < 0.25 * peakOfBreak) return 'g'
  const zcr = crossings / (head.length / sampleRate)
  if (zcr < 1500) return 'k'
  if (zcr > 6000) return ringsLongerThan(samples, sampleRate, 0.4) ? 'c' : 'h'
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
