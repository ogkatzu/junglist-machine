import {
  chopEqual,
  guessBars,
  moveMarker,
  originalTempo,
  remapSliceIndex,
  slicesFromOnsets,
} from './breakInfo'

describe('originalTempo and guessBars', () => {
  test('a 7.03 s Amen is 4 bars at 136.6 BPM', () => {
    expect(originalTempo(7.03, 4)).toBe(136.6)
    expect(guessBars(7.03)).toBe(4)
  })

  test('very short and very long files still get a bar count from 1, 2, 4 or 8', () => {
    expect([1, 2, 4, 8]).toContain(guessBars(0.2))
    expect([1, 2, 4, 8]).toContain(guessBars(90))
  })
})

describe('chopEqual', () => {
  test('16 contiguous slices covering the whole break', () => {
    const s = chopEqual(8, 16)
    expect(s).toHaveLength(16)
    expect(s[0].start).toBe(0)
    expect(s[15].end).toBe(8)
    for (let i = 1; i < 16; i++) expect(s[i].start).toBe(s[i - 1].end)
  })
})

describe('slicesFromOnsets', () => {
  test('fewer than 4 onsets falls back to 16 equal slices', () => {
    expect(slicesFromOnsets([0.5, 1], 8)).toEqual(chopEqual(8, 16))
  })

  test('one slice per onset, the first starting at 0', () => {
    const s = slicesFromOnsets([0.1, 0.9, 1.7, 2.6, 3.4], 4)
    expect(s).toHaveLength(5)
    expect(s[0].start).toBe(0)
    expect(s[1].start).toBe(0.9)
    expect(s[4].end).toBe(4)
  })

  test('a lead-in before the first hit keeps that hit as its own slice', () => {
    const s = slicesFromOnsets([0.25, 0.9, 1.7, 2.6], 4)
    expect(s.map((x) => x.start)).toEqual([0, 0.25, 0.9, 1.7, 2.6])
  })

  test('caps at 32 slices', () => {
    const onsets = Array.from({ length: 40 }, (_, i) => i * 0.1)
    expect(slicesFromOnsets(onsets, 4)).toHaveLength(32)
  })
})

describe('moveMarker', () => {
  test('moves the boundary between two slices', () => {
    const s = moveMarker(chopEqual(4, 4), 1, 0.5)
    expect(s[0]).toEqual({ start: 0, end: 0.5 })
    expect(s[1].start).toBe(0.5)
  })

  test('cannot cross a neighbour', () => {
    const s = moveMarker(chopEqual(4, 4), 1, 3)
    expect(s[1].start).toBeCloseTo(2 - 0.01)
    expect(s[0].end).toBeCloseTo(2 - 0.01)
  })

  test('keeps extra fields like kind', () => {
    const s = moveMarker(chopEqual(4, 2).map((x) => ({ ...x, kind: 'k' as const })), 1, 1.5)
    expect(s[0].kind).toBe('k')
  })
})

describe('remapSliceIndex', () => {
  test('maps proportionally between slice counts', () => {
    expect(remapSliceIndex(15, 16, 8)).toBe(7)
    expect(remapSliceIndex(3, 8, 32)).toBe(12)
  })

  test('never points past the last slice', () => {
    expect(remapSliceIndex(40, 16, 8)).toBe(7)
  })
})
