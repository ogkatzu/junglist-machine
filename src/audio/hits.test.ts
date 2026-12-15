import { emptyStep } from '../model/pattern'
import { planHit, rollHits, stepDuration, swingDelay, type Hit } from './hits'

const slice = { start: 1, end: 1.5, kind: 's' as const }
const step = (patch = {}) => ({ ...emptyStep(), slice: 0, ...patch })

test('a 16th note at 170 BPM', () => {
  expect(stepDuration(170)).toBeCloseTo(0.08824, 5)
})

test('swing delays only the off-beat 16ths', () => {
  expect(swingDelay(1, 170, 0.2)).toBeCloseTo(0.2 * 0.08824 * 0.5, 5)
  expect(swingDelay(2, 170, 0.2)).toBe(0)
})

test('the break is sped up to the song tempo, and pitch multiplies on top', () => {
  expect(planHit(step(), slice, 7, 170, 136.6)!.rate).toBeCloseTo(1.2445, 3)
  expect(planHit(step({ pitch: 12 }), slice, 7, 170, 136.6)!.rate).toBeCloseTo(2 * 1.2445, 3)
})

test('length plays part of the slice', () => {
  expect(planHit(step({ length: 0.5 }), slice, 7, 170, 136.6)!.duration).toBeCloseTo(0.25)
  expect(planHit(step(), slice, 7, 170, 136.6)!.offset).toBe(1)
})

test('backwards reads from the reversed break', () => {
  const h = planHit(step({ reverse: true }), slice, 7, 170, 136.6)!
  expect(h.reverse).toBe(true)
  expect(h.offset).toBeCloseTo(5.5)
})

test('volume becomes gain', () => {
  expect(planHit(step({ volume: 0.4 }), slice, 7, 170, 136.6)!.gain).toBe(0.4)
})

test('muted, empty or missing slices make no sound', () => {
  expect(planHit(step({ muted: true }), slice, 7, 170, 136.6)).toBeNull()
  expect(planHit(emptyStep(), slice, 7, 170, 136.6)).toBeNull()
  expect(planHit(step(), undefined, 7, 170, 136.6)).toBeNull()
})

describe('rolls', () => {
  const h: Hit = { offset: 1, duration: 0.2, rate: 1, reverse: false, gain: 0.9 }

  test('roll 1 returns the hit unchanged', () => {
    expect(rollHits(h, 0.088, 1)).toEqual([{ delay: 0, hit: h }])
  })

  test('a ×3 roll spaces hits a third of a step apart and fades them', () => {
    const r = rollHits(h, 0.09, 3)
    expect(r.map((x) => x.delay)).toEqual([0, expect.closeTo(0.03), expect.closeTo(0.06)])
    expect(r[0].hit.gain).toBeCloseTo(0.9)
    expect(r[1].hit.gain).toBeCloseTo(0.765)
    expect(r[2].hit.gain).toBeCloseTo(0.65025)
    for (const x of r) expect(x.hit.duration).toBeCloseTo(0.03)
  })

  test('roll gap is converted to buffer time by rate', () => {
    const r = rollHits({ ...h, rate: 2 }, 0.1, 2)
    for (const x of r) expect(x.hit.duration).toBeCloseTo(0.1)
  })

  test('roll hits stay inside the step', () => {
    for (const roll of [2, 3, 4]) {
      for (const rate of [0.5, 1, 2.5]) {
        const r = rollHits({ ...h, rate, duration: 5 }, 0.088, roll)
        const last = r[r.length - 1]
        expect(last.delay + last.hit.duration / rate).toBeLessThanOrEqual(0.088 + 1e-9)
      }
    }
  })
})
