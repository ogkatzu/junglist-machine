import {
  addBassNote,
  defaultBass,
  defaultMix,
  isSampleId,
  SAMPLE_START,
  SUB_808,
  SUB_808_START,
  voiceSound,
  deleteBassNote,
  emptyBassPattern,
  resizeBassNote,
  rowName,
  rowToMidi,
  setBassBars,
  toggleBassSlide,
  type BassPattern,
} from './bass'

const aMinor = { root: 'A', scale: 'natural-minor' } as const
const n = (start: number, length: number, row = 0, slide = false) => ({ start, length, row, slide })

describe('rowToMidi', () => {
  test('A minor rows are A1 up to A2 in the scale', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((r) => rowToMidi(aMinor, r))).toEqual([33, 35, 36, 38, 40, 41, 43, 45])
  })
  test('works for any root and scale', () => {
    expect(rowToMidi({ root: 'A', scale: 'dorian' }, 5)).toBe(42)
    expect(rowToMidi({ root: 'C', scale: 'major' }, 0)).toBe(24)
    expect(rowToMidi({ root: 'C', scale: 'major' }, 7)).toBe(36)
  })
  test('rowName names the A minor rows', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((r) => rowName(aMinor, r))).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A'])
  })
})

describe('addBassNote', () => {
  test('places a 1-step note and drops the line', () => {
    const p: BassPattern = { ...emptyBassPattern(), line: 'roller' }
    const next = addBassNote(p, 4, 0)
    expect(next.notes).toEqual([n(4, 1)])
    expect(next.line).toBeUndefined()
  })
  test('cuts a note that covers the step short', () => {
    const p: BassPattern = { bars: 2, notes: [n(4, 4)] }
    expect(addBassNote(p, 6, 2).notes).toEqual([n(4, 2), n(6, 1, 2)])
  })
  test('replaces a note starting on the step', () => {
    const p: BassPattern = { bars: 2, notes: [n(4, 4)] }
    expect(addBassNote(p, 4, 3).notes).toEqual([n(4, 1, 3)])
  })
  test('keeps notes sorted by start', () => {
    const p: BassPattern = { bars: 2, notes: [n(0, 1), n(8, 1)] }
    expect(addBassNote(p, 4, 1).notes.map((x) => x.start)).toEqual([0, 4, 8])
  })
  test('ignores a step or row outside the screen', () => {
    const p = emptyBassPattern(1)
    expect(addBassNote(p, 16, 0)).toBe(p)
    expect(addBassNote(p, 0, 8)).toBe(p)
    expect(addBassNote(p, -1, 0)).toBe(p)
  })
})

describe('resizeBassNote', () => {
  const p: BassPattern = { bars: 1, notes: [n(0, 2), n(4, 1), n(12, 1)] }
  test('clamps to at least 1 step', () => {
    expect(resizeBassNote(p, 0, 0).notes[0].length).toBe(1)
  })
  test('clamps to the next note start', () => {
    expect(resizeBassNote(p, 0, 9).notes[0].length).toBe(4)
  })
  test('clamps the last note to the pattern end', () => {
    expect(resizeBassNote(p, 2, 10).notes[2].length).toBe(4)
  })
  test('same length or bad index returns the same object', () => {
    expect(resizeBassNote(p, 0, 2)).toBe(p)
    expect(resizeBassNote(p, 5, 2)).toBe(p)
  })
})

describe('toggleBassSlide and deleteBassNote', () => {
  const p: BassPattern = { bars: 1, notes: [n(0, 2), n(2, 2)], line: 'drift' }
  test('toggleBassSlide flips slide and drops the line', () => {
    const next = toggleBassSlide(p, 1)
    expect(next.notes[1].slide).toBe(true)
    expect(next.line).toBeUndefined()
  })
  test('deleteBassNote removes', () => {
    expect(deleteBassNote(p, 0).notes).toEqual([n(2, 2)])
  })
  test('out-of-range index returns the same object', () => {
    expect(toggleBassSlide(p, 2)).toBe(p)
    expect(deleteBassNote(p, -1)).toBe(p)
  })
})

describe('setBassBars', () => {
  test('2 → 1 drops notes past the end and trims one crossing it', () => {
    const p: BassPattern = { bars: 2, notes: [n(0, 2), n(14, 4), n(20, 2)] }
    expect(setBassBars(p, 1).notes).toEqual([n(0, 2), n(14, 2)])
  })
  test('1 → 4 repeats the line', () => {
    const p: BassPattern = { bars: 1, notes: [n(0, 2), n(8, 1, 4, true)], line: 'roller' }
    const next = setBassBars(p, 4)
    expect(next.bars).toBe(4)
    expect(next.notes.map((x) => x.start)).toEqual([0, 8, 16, 24, 32, 40, 48, 56])
    expect(next.notes[7]).toEqual(n(56, 1, 4, true))
    expect(next.line).toBe('roller')
  })
  test('same bars returns the same object', () => {
    const p = emptyBassPattern(2)
    expect(setBassBars(p, 2)).toBe(p)
  })
})

describe('defaults', () => {
  test('defaultBass: 808 sub, three empty 2-bar patterns, A', () => {
    const b = defaultBass()
    expect(b.sound).toEqual({ id: SUB_808, ...SUB_808_START })
    expect(SUB_808_START).toEqual({ grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false })
    expect(b.current).toBe('A')
    for (const id of ['A', 'B', 'C'] as const) expect(b.patterns[id]).toEqual({ bars: 2, notes: [] })
  })
  test('defaultMix: volume 0.8, no mute or solo', () => {
    expect(defaultMix()).toEqual({
      break: { volume: 0.8, mute: false, solo: false },
      bass: { volume: 0.8, mute: false, solo: false },
    })
  })
})

describe('voiceSound', () => {
  const id = 'a'.repeat(64)
  test('falls back to 808 SUB start when the sample is missing', () => {
    expect(voiceSound({ id, ...SAMPLE_START, grit: 0.9 }, false)).toEqual({ id: SUB_808, ...SUB_808_START })
    const here = { id, ...SAMPLE_START, grit: 0.9 }
    expect(voiceSound(here, true)).toEqual(here)
    const sub = { id: SUB_808, ...SUB_808_START, grit: 0.5 }
    expect(voiceSound(sub, false)).toEqual(sub)
    expect(voiceSound(sub, true)).toEqual(sub)
  })
  test('isSampleId is a 64-char lowercase hex', () => {
    expect(isSampleId(id)).toBe(true)
    expect(isSampleId('808-sub')).toBe(false)
    expect(isSampleId('A'.repeat(64))).toBe(false)
  })
})
