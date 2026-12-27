/** Length of the crossfade that hides the jump when a sample loops. */
export const SEAM_SECONDS = 0.02

/** The part of a sample that loops: half a second (or half the sample), starting 45% in. */
export function loopRegion(durationSec: number): { start: number; end: number } {
  const d = Math.max(0, durationSec)
  const start = Math.min(d, 0.45 * d)
  const end = Math.min(d, start + Math.min(0.5, 0.5 * d))
  return { start, end }
}

/**
 * Copies of the channels where the last SEAM_SECONDS before `end` fade into the audio
 * just before `start`, so jumping from `end` back to `start` is continuous.
 */
export function seamChannels(
  channels: Float32Array[],
  sampleRate: number,
  region: { start: number; end: number },
): Float32Array[] {
  return channels.map((ch) => {
    const out = Float32Array.from(ch)
    const endIdx = Math.min(ch.length, Math.round(region.end * sampleRate))
    const startIdx = Math.round(region.start * sampleRate)
    const n = Math.min(Math.round(SEAM_SECONDS * sampleRate), startIdx, endIdx)
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / n
      out[endIdx - n + i] = ch[endIdx - n + i] * (1 - t) + ch[startIdx - n + i] * t
    }
    return out
  })
}
