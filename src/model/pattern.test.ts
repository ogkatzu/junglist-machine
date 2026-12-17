import { chopEqual } from './breakInfo'
import {
  emptyPattern,
  emptyStep,
  originalOrderPattern,
  remapPattern,
  setPatternBars,
  updateStep,
  type Roll,
} from './pattern'

const starts = chopEqual(7.03, 16).map((s) => s.start)

describe('originalOrderPattern', () => {
  test('4 bars: the 16 slices land on every 4th step in order', () => {
    const p = originalOrderPattern(4, starts, 7.03, 4)
    expect(p.steps).toHaveLength(64)
    for (let k = 0; k < 16; k++) expect(p.steps[k * 4].slice).toBe(k)
    expect(p.steps.filter((s) => s.slice !== null)).toHaveLength(16)
  })

  test('2 bars keeps only the first half of the break', () => {
    const p = originalOrderPattern(2, starts, 7.03, 4)
    expect(p.steps).toHaveLength(32)
    expect(p.steps.filter((s) => s.slice !== null).map((s) => s.slice)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  test('a 1-bar break repeats to fill a 2-bar pattern', () => {
    const one = chopEqual(1.7, 4).map((s) => s.start)
    const p = originalOrderPattern(2, one, 1.7, 1)
    expect(p.steps[0].slice).toBe(0)
    expect(p.steps[16].slice).toBe(0)
    expect(p.steps[28].slice).toBe(3)
  })
})

describe('setPatternBars', () => {
  const p2 = originalOrderPattern(2, starts, 7.03, 4)

  test('growing repeats the existing bars', () => {
    const p4 = setPatternBars(p2, 4)
    expect(p4.bars).toBe(4)
    expect(p4.steps).toHaveLength(64)
    expect(p4.steps.slice(32)).toEqual(p2.steps)
  })

  test('shrinking keeps the first bars', () => {
    const p1 = setPatternBars(p2, 1)
    expect(p1.steps).toEqual(p2.steps.slice(0, 16))
  })
})

describe('updateStep', () => {
  test('clamps pitch, volume and length and leaves the original alone', () => {
    const p = emptyPattern(1)
    const q = updateStep(p, 0, { pitch: 40, volume: -1, length: 0 })
    expect(q.steps[0]).toMatchObject({ pitch: 12, volume: 0, length: 0.1 })
    expect(p.steps[0]).toEqual(emptyStep())
  })
})

describe('remapPattern', () => {
  test('16 → 8 slices maps 15 → 7 and leaves empty steps empty', () => {
    const p = updateStep(emptyPattern(1), 3, { slice: 15 })
    const q = remapPattern(p, 16, 8)
    expect(q.steps[3].slice).toBe(7)
    expect(q.steps[0].slice).toBeNull()
  })
})

describe('emptyPattern', () => {
  test('defaults to 2 bars of empty steps', () => {
    const p = emptyPattern()
    expect(p.bars).toBe(2)
    expect(p.steps).toHaveLength(32)
    expect(emptyStep()).toEqual({ slice: null, pitch: 0, volume: 0.9, length: 1, reverse: false, muted: false, roll: 1 })
  })
})

test('updateStep clamps roll to a whole number from 1 to 4', () => {
  const p = emptyPattern(1)
  expect(updateStep(p, 0, { roll: 7 as Roll }).steps[0].roll).toBe(4)
  expect(updateStep(p, 0, { roll: 0 as Roll }).steps[0].roll).toBe(1)
  expect(updateStep(p, 0, { roll: 2.6 as Roll }).steps[0].roll).toBe(3)
})

describe('updateStep polish', () => {
  test('updateStep returns the same pattern when the patch changes nothing', () => {
    const p = originalOrderPattern(1, [0, 0.1, 0.2, 0.3], 1.6, 1)
    expect(updateStep(p, 0, { volume: p.steps[0].volume })).toBe(p)
    expect(updateStep(p, 0, { pitch: 0.2 })).toBe(p)
  })

  test('a roll that is not a finite number becomes 1', () => {
    const p = originalOrderPattern(1, [0, 0.1], 1.6, 1)
    const q = updateStep(p, 0, { roll: 3 })
    expect(updateStep(q, 0, { roll: NaN as Roll }).steps[0].roll).toBe(1)
    expect(updateStep(q, 0, { roll: Infinity as Roll }).steps[0].roll).toBe(1)
  })
})

test('RESET on a step with no roll key adds no undo step', () => {
  const p = emptyPattern(1)
  const { roll: _roll, ...noRoll } = emptyStep()
  const old = { ...p, steps: p.steps.map((st, i) => (i === 0 ? (noRoll as typeof st) : st)) }
  expect(updateStep(old, 0, emptyStep())).toBe(old)
})
