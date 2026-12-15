import { classifyBreak } from './classify'
import { detectOnsets } from './onsets'
import { peaks } from './peaks'
import { SR, noiseBurst, placeAt, silence, sineBurst, snareHit } from './testSignals'
import { chopEqual } from '../../model/breakInfo'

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

describe('peaks', () => {
  test('min and max per bucket', () => {
    const p = peaks(new Float32Array([0, 1, -1, 0.5]), 2)
    expect(Array.from(p.min)).toEqual([0, -1])
    expect(Array.from(p.max)).toEqual([1, 0.5])
  })
})

describe('classifyBreak', () => {
  // two bars of 8ths at 100 BPM (beat 0.3 s) with a bright cymbal ringing under everything, like a real break
  const EIGHTH = 0.15
  const PLAYED = 'k h s h h k s g k h s h h k s h'.split(' ')
  const kick = () => {
    const body = sineBurst(60, 0.14, 0.9)
    const click = snareHit(0.01, 0.4)
    return body.map((v, i) => v + (click[i] ?? 0))
  }
  const hit = (k: string) => (k === 'k' ? kick() : k === 's' ? snareHit(0.12, 0.8) : k === 'g' ? snareHit(0.12, 0.2) : noiseBurst(0.05, 0.45, { seed: 9 }))
  const wash = noiseBurst(2.4, 0.12, { decay: false, seed: 11 })
  const busy = placeAt(2.4, [[0, wash], ...PLAYED.map((k, i): [number, Float32Array] => [i * EIGHTH, hit(k)])])

  test('names each hit of a busy break with a cymbal ringing under it', () => {
    expect(classifyBreak(chopEqual(2.4, 16), busy, SR, 0.3).join(' ')).toBe(PLAYED.join(' '))
  })

  test('a break with no kick drum has no kicks', () => {
    const noKick = placeAt(1.2, [[0, wash.subarray(0, Math.round(1.2 * SR))], ...'s h s h h s h s'.split(' ').map((k, i): [number, Float32Array] => [i * EIGHTH, hit(k)])])
    expect(classifyBreak(chopEqual(1.2, 8), noKick, SR, 0.3)).not.toContain('k')
  })

  test('a break with its bass cut still finds kicks on beats 1 and 3', () => {
    const thin = () => {
      const tone = sineBurst(400, 0.14, 0.8)
      const grit = noiseBurst(0.14, 0.12, { seed: 4 })
      return tone.map((v, i) => v + grit[i])
    }
    const sig = placeAt(2.4, 'k s k s k s k s'.split(' ').map((k, i): [number, Float32Array] => [i * 0.3, k === 'k' ? thin() : snareHit(0.12, 0.8)]))
    expect(classifyBreak(chopEqual(2.4, 8), sig, SR, 0.3).join(' ')).toBe('k s k s k s k s')
  })

  test('a long ringing bright hit is a crash', () => {
    const sig = placeAt(1.3, [[0, kick()], [0.3, noiseBurst(1, 0.8, { decay: false, seed: 2 })]])
    expect(classifyBreak([{ start: 0, end: 0.3 }, { start: 0.3, end: 1.3 }], sig, SR)).toEqual(['k', 'c'])
  })

  test('silence is all ghosts', () => {
    expect(classifyBreak(chopEqual(1, 4), silence(1), SR)).toEqual(['g', 'g', 'g', 'g'])
  })
})
