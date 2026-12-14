import { classifySlice } from './classify'
import { detectOnsets } from './onsets'
import { peaks } from './peaks'
import { SR, bandNoise, noiseBurst, placeAt, silence, sineBurst, snareHit } from './testSignals'

describe('detectOnsets', () => {
  test('finds four hits within 25 ms of where they are', () => {
    const truth = [0, 0.5, 1.0, 1.5]
    const sig = placeAt(2, truth.map((t, i) => [t, noiseBurst(0.12, 0.8, { seed: i + 1 })]))
    const found = detectOnsets(sig, SR)
    expect(found).toHaveLength(4)
    found.forEach((t, i) => expect(Math.abs(t - truth[i])).toBeLessThanOrEqual(0.025))
  })

  test('silence has no hits', () => {
    expect(detectOnsets(silence(1), SR)).toEqual([])
  })

  test('two hits 30 ms apart count as one', () => {
    const sig = placeAt(1, [[0.2, noiseBurst(0.1, 0.8, { seed: 1 })], [0.23, noiseBurst(0.1, 0.8, { seed: 2 })]])
    expect(detectOnsets(sig, SR)).toHaveLength(1)
  })
})

describe('classifySlice', () => {
  test('a low thump is a kick', () => {
    expect(classifySlice(sineBurst(60, 0.15, 0.9), SR, 0.9)).toBe('k')
  })

  test('a short burst of bright noise is a hat', () => {
    expect(classifySlice(noiseBurst(0.05, 0.9), SR, 0.9)).toBe('h')
  })

  test('mid-range noise is a snare', () => {
    expect(classifySlice(bandNoise(0.15, 0.8), SR, 0.9)).toBe('s')
  })

  test('a snare with a body tone under its noise is a snare, not a hat', () => {
    expect(classifySlice(snareHit(0.15, 0.9), SR, 0.9)).toBe('s')
  })

  test('a quiet hit is a ghost note', () => {
    expect(classifySlice(bandNoise(0.15, 0.1), SR, 0.9)).toBe('g')
  })

  test('long steady bright noise is a crash', () => {
    expect(classifySlice(noiseBurst(0.8, 0.8, { decay: false }), SR, 0.9)).toBe('c')
  })
})

describe('peaks', () => {
  test('min and max per bucket', () => {
    const p = peaks(new Float32Array([0, 1, -1, 0.5]), 2)
    expect(Array.from(p.min)).toEqual([0, -1])
    expect(Array.from(p.max)).toEqual([1, 0.5])
  })
})
