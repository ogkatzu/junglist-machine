import { BASS_SOUND_IDS, BASS_SOUNDS, LINE_IDS, LINE_LABELS, linePattern } from './bassPresets'
import type { PatternBars } from './pattern'

const BARS: PatternBars[] = [1, 2, 4]

describe('LINE presets', () => {
  for (const id of LINE_IDS) {
    for (const bars of BARS) {
      test(`${id} at ${bars} bar(s) is a clean mono line`, () => {
        const p = linePattern(id, bars)
        expect(p.bars).toBe(bars)
        expect(p.line).toBe(id)
        expect(p.notes[0]).toMatchObject({ start: 0, row: 0 })
        p.notes.forEach((n, i) => {
          expect([0, 4, 6, 7]).toContain(n.row)
          expect(n.length).toBeGreaterThanOrEqual(1)
          expect(n.start + n.length).toBeLessThanOrEqual(bars * 16)
          if (i > 0) expect(n.start).toBeGreaterThanOrEqual(p.notes[i - 1].start + p.notes[i - 1].length)
        })
      })
    }
    test(`${id}: 4 bars repeats 2 bars, 1 bar is the first bar`, () => {
      const two = linePattern(id, 2).notes
      expect(linePattern(id, 4).notes).toEqual([...two, ...two.map((n) => ({ ...n, start: n.start + 32 }))])
      expect(linePattern(id, 1).notes).toEqual(
        two.filter((n) => n.start < 16).map((n) => ({ ...n, length: Math.min(n.length, 16 - n.start) })),
      )
    })
  }
  test('drift slides', () => {
    expect(linePattern('drift', 2).notes.some((n) => n.slide)).toBe(true)
  })
  test('half has few long notes', () => {
    const notes = linePattern('half', 2).notes
    expect(notes.length).toBeLessThanOrEqual(4)
    notes.forEach((n) => expect(n.length).toBeGreaterThanOrEqual(6))
  })
  test('labels', () => {
    expect(LINE_IDS.map((i) => LINE_LABELS[i])).toEqual(['ROLLER', 'HALF', 'OFFBEAT', 'DRIFT'])
  })
})

describe('SOUND presets', () => {
  test('one sound for now: the 808 sub, tuned in the sound lab (GRIT 2.5, TAIL 0.25 s, GLIDE 0.12 s)', () => {
    expect(BASS_SOUND_IDS).toEqual(['808-sub'])
    expect(BASS_SOUNDS['808-sub']).toEqual({ label: '808 SUB', grit: 0.31, tail: 0.41, glide: 0.43 })
  })
})
