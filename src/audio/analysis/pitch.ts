const UNSURE = 33 // A1

/** Guesses a bass one-shot's home note (MIDI, integer). 33 (A1) when unsure. */
export function guessHome(samples: Float32Array, sampleRate: number): number {
  const start = Math.floor(samples.length * 0.1)
  const end = Math.min(samples.length, start + Math.floor(sampleRate * 0.5))
  const minLag = Math.floor(sampleRate / 200)
  const maxLag = Math.ceil(sampleRate / 25)
  if (end - start <= maxLag + 1) return UNSURE

  const r = new Float64Array(maxLag + 2)
  let best = 0
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let cross = 0
    let a = 0
    let b = 0
    for (let i = start; i + lag < end; i++) {
      const x = samples[i]
      const y = samples[i + lag]
      cross += x * y
      a += x * x
      b += y * y
    }
    const norm = Math.sqrt(a * b)
    r[lag] = norm > 1e-12 ? cross / norm : 0
    if (lag <= maxLag && r[lag] > best) best = r[lag]
  }
  if (best < 0.5) return UNSURE

  // First local peak that is nearly as strong as the best (avoids octave-down picks).
  for (let lag = minLag + 1; lag <= maxLag; lag++) {
    if (r[lag] < 0.9 * best || r[lag] < r[lag - 1] || r[lag] < r[lag + 1]) continue
    const a = r[lag - 1]
    const c = r[lag + 1]
    const denom = a - 2 * r[lag] + c
    const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0
    const freq = sampleRate / (lag + shift)
    return Math.round(69 + 12 * Math.log2(freq / 440))
  }
  return UNSURE
}
