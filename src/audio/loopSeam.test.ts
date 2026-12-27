import { describe, expect, it } from 'vitest'
import { loopRegion, SEAM_SECONDS, seamChannels } from './loopSeam'

const RATE = 44100

function sine(freq: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE))
  for (let i = 0; i < out.length; i++) out[i] = Math.sin((2 * Math.PI * freq * i) / RATE)
  return out
}

describe('loopRegion', () => {
  it('starts at 45% and lasts half a second for long samples', () => {
    const r = loopRegion(2)
    expect(r.start).toBeCloseTo(0.9)
    expect(r.end).toBeCloseTo(1.4)
  })

  it('uses half the length for short samples', () => {
    const r = loopRegion(0.8)
    expect(r.start).toBeCloseTo(0.36)
    expect(r.end).toBeCloseTo(0.76)
  })

  it('never goes past the end of the sample', () => {
    const r = loopRegion(0)
    expect(r.start).toBe(0)
    expect(r.end).toBe(0)
  })
})

describe('seamChannels', () => {
  // 997 Hz: a 0.5 s loop holds 498.5 cycles, so the raw jump is large.
  const input = sine(997, 2)
  const region = loopRegion(2)
  const startIdx = Math.round(region.start * RATE)
  const endIdx = Math.round(region.end * RATE)
  const n = Math.round(SEAM_SECONDS * RATE)

  it('makes the jump from loop end back to loop start small', () => {
    const rawJump = Math.abs(input[endIdx - 1] - input[startIdx])
    expect(rawJump).toBeGreaterThan(0.3)
    const [out] = seamChannels([input], RATE, region)
    expect(Math.abs(out[endIdx - 1] - out[startIdx])).toBeLessThan(0.05)
  })

  it('leaves everything outside the last 20 ms before the end unchanged', () => {
    const [out] = seamChannels([input], RATE, region)
    expect(out.length).toBe(input.length)
    for (let i = 0; i < endIdx - n; i++) expect(out[i]).toBe(input[i])
    for (let i = endIdx; i < input.length; i++) expect(out[i]).toBe(input[i])
  })

  it('does not modify its input', () => {
    const copy = Float32Array.from(input)
    const [out] = seamChannels([input], RATE, region)
    expect(out).not.toBe(input)
    expect(input).toEqual(copy)
  })

  it('handles every channel', () => {
    const outs = seamChannels([input, input], RATE, region)
    expect(outs).toHaveLength(2)
    expect(outs[1]).toEqual(outs[0])
  })

  it('shortens the seam when the loop starts early', () => {
    const short = sine(997, 0.1)
    const [out] = seamChannels([short], RATE, { start: 0.005, end: 0.05 })
    expect(out.length).toBe(short.length)
    expect(Number.isFinite(out[Math.round(0.05 * RATE) - 1])).toBe(true)
  })
})
