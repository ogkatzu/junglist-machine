/** Synthetic signals for analysis tests. Deterministic: noise uses a fixed seed. */
export const SR = 44100

function rng(seed = 7) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function silence(sec: number, sr = SR): Float32Array {
  return new Float32Array(Math.round(sec * sr))
}

/** Sine at freq with a fast exponential decay (a kick-like thump). */
export function sineBurst(freq: number, sec: number, amp: number, sr = SR): Float32Array {
  const n = Math.round(sec * sr)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr) * Math.exp(-i / (sr * 0.08))
  return out
}

/** White noise. decay=true fades it out like a drum hit; false keeps it steady. */
export function noiseBurst(sec: number, amp: number, opts: { decay?: boolean; seed?: number } = {}, sr = SR): Float32Array {
  const { decay = true, seed = 7 } = opts
  const r = rng(seed)
  const n = Math.round(sec * sr)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = amp * (r() * 2 - 1) * (decay ? Math.exp(-i / (sr * 0.03)) : 1)
  return out
}

/** Noise through a 2 kHz band-pass resonator, normalised to peak amp (a snare-like crack). */
export function bandNoise(sec: number, amp: number, centerHz = 2000, sr = SR): Float32Array {
  const src = noiseBurst(sec, 1, { decay: false, seed: 3 }, sr)
  const w = (2 * Math.PI * centerHz) / sr
  const rr = 0.97
  const a1 = 2 * rr * Math.cos(w)
  const a2 = -rr * rr
  const out = new Float32Array(src.length)
  for (let i = 0; i < src.length; i++) {
    out[i] = src[i] + a1 * (i > 0 ? out[i - 1] : 0) + a2 * (i > 1 ? out[i - 2] : 0)
  }
  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * amp
  return out
}

export function concat(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Places each burst at its time (seconds) inside a silent buffer of totalSec. */
export function placeAt(totalSec: number, items: Array<[number, Float32Array]>, sr = SR): Float32Array {
  const out = silence(totalSec, sr)
  for (const [t, sig] of items) {
    const at = Math.round(t * sr)
    for (let i = 0; i < sig.length && at + i < out.length; i++) out[at + i] += sig[i]
  }
  return out
}

/** A snare-like hit: noise over a 190 Hz body, decaying together (like a real snare). */
export function snareHit(sec: number, amp: number, sr = SR): Float32Array {
  const noise = noiseBurst(sec, 1, { decay: false, seed: 5 }, sr)
  const out = new Float32Array(noise.length)
  for (let i = 0; i < out.length; i++) {
    out[i] = amp * Math.exp(-i / (sr * 0.04)) * (0.6 * noise[i] + 0.4 * Math.sin((2 * Math.PI * 190 * i) / sr))
  }
  return out
}

/** A steady sawtooth (-amp to amp) at freq. */
export function saw(freq: number, sec: number, amp = 0.8, sr = SR): Float32Array {
  const n = Math.round(sec * sr)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = amp * (2 * ((i * freq) / sr % 1) - 1)
  return out
}
