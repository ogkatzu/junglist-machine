import { describe, expect, test } from 'vitest'
import { encodeWav, normalize } from './wav'

const str = (v: DataView, at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)))

describe('encodeWav', () => {
  test('writes a 44-byte stereo 16-bit 44.1 kHz header', () => {
    const v = new DataView(encodeWav([new Float32Array(3), new Float32Array(3)], 44100))
    expect(v.byteLength).toBe(44 + 12)
    expect(str(v, 0)).toBe('RIFF')
    expect(v.getUint32(4, true)).toBe(36 + 12)
    expect(str(v, 8)).toBe('WAVE')
    expect(str(v, 12)).toBe('fmt ')
    expect(v.getUint32(16, true)).toBe(16)
    expect(v.getUint16(20, true)).toBe(1)
    expect(v.getUint16(22, true)).toBe(2)
    expect(v.getUint32(24, true)).toBe(44100)
    expect(v.getUint32(28, true)).toBe(176400)
    expect(v.getUint16(32, true)).toBe(4)
    expect(v.getUint16(34, true)).toBe(16)
    expect(str(v, 36)).toBe('data')
    expect(v.getUint32(40, true)).toBe(12)
  })

  test('turns samples into 16-bit values, clamping past full scale', () => {
    const ch = new Float32Array([1, -1, 0, 0.5, 2, -3])
    const v = new DataView(encodeWav([ch, ch], 44100))
    const left = [0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 4, true))
    expect(left).toEqual([32767, -32768, 0, 16384, 32767, -32768])
  })

  test('interleaves left and right', () => {
    const v = new DataView(encodeWav([new Float32Array([0.5, 0]), new Float32Array([0, 0.5])], 44100))
    expect([0, 1, 2, 3].map((i) => v.getInt16(44 + i * 2, true))).toEqual([16384, 0, 0, 16384])
  })
})

describe('normalize', () => {
  const peak = (chs: Float32Array[]) => Math.max(...chs.flatMap((c) => [...c].map(Math.abs)))

  test('brings the peak to -1 dBFS', () => {
    const chs = [new Float32Array([0.5, -0.25]), new Float32Array([0.1, 0])]
    normalize(chs)
    expect(peak(chs)).toBeCloseTo(10 ** (-1 / 20), 5)
  })

  test('leaves silence alone', () => {
    const chs = [new Float32Array(4), new Float32Array(4)]
    expect(normalize(chs)).toBe(1)
    expect(peak(chs)).toBe(0)
  })

  test('boosts at most +24 dB', () => {
    const chs = [new Float32Array([0.001]), new Float32Array([0])]
    expect(normalize(chs)).toBeCloseTo(10 ** (24 / 20), 5)
  })
})
