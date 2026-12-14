const FRAME = 1024
const HOP = 512

/**
 * Times (seconds) where a new hit starts. Energy per frame, positive change between
 * frames, threshold at mean + 1.5 standard deviations, local peaks at least minGapSec apart.
 */
export function detectOnsets(samples: Float32Array, sampleRate: number, opts: { minGapSec?: number } = {}): number[] {
  const minGap = opts.minGapSec ?? 0.07
  const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1)
  if (frames === 0) return []
  const energy = new Float64Array(frames)
  for (let f = 0; f < frames; f++) {
    let e = 0
    const at = f * HOP
    for (let i = 0; i < FRAME; i++) e += samples[at + i] * samples[at + i]
    energy[f] = e
  }
  const d = new Float64Array(frames)
  for (let f = 0; f < frames; f++) d[f] = Math.max(0, energy[f] - (f > 0 ? energy[f - 1] : 0))
  let mean = 0
  for (const v of d) mean += v
  mean /= frames
  let variance = 0
  for (const v of d) variance += (v - mean) ** 2
  const threshold = mean + 1.5 * Math.sqrt(variance / frames)

  const out: number[] = []
  for (let f = 0; f < frames; f++) {
    const v = d[f]
    if (v <= threshold || v <= 0) continue
    if (f > 0 && v < d[f - 1]) continue
    if (f + 1 < frames && v < d[f + 1]) continue
    const t = (f * HOP) / sampleRate
    if (out.length && t - out[out.length - 1] < minGap) continue
    out.push(t)
  }
  return out
}
