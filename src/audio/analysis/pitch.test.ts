import { describe, expect, it } from 'vitest'
import { guessHome } from './pitch'
import { SR, concat, noiseBurst, saw, silence } from './testSignals'

function sine(freq: number, sec: number): Float32Array {
  const out = new Float32Array(Math.round(sec * SR))
  for (let i = 0; i < out.length; i++) out[i] = 0.8 * Math.sin((2 * Math.PI * freq * i) / SR)
  return out
}

describe('guessHome', () => {
  it('finds A1 for a 55 Hz sine', () => expect(guessHome(sine(55, 1), SR)).toBe(33))
  it('finds F#1 for a 46.25 Hz sine', () => expect(guessHome(sine(46.25, 1), SR)).toBe(30))
  it('finds D2 for a 73.42 Hz saw', () => expect(guessHome(saw(73.42, 1), SR)).toBe(38))
  it('ignores a noisy start', () => {
    const sig = concat(noiseBurst(0.1, 0.8, { decay: false }), sine(61.74, 1))
    expect(guessHome(sig, SR)).toBe(35)
  })
  it('returns A1 for silence', () => expect(guessHome(silence(1), SR)).toBe(33))
  it('returns A1 for white noise', () => expect(guessHome(noiseBurst(1, 0.8, { decay: false }), SR)).toBe(33))
  it('returns A1 for a signal too short to measure', () => expect(guessHome(sine(55, 0.01), SR)).toBe(33))
})
