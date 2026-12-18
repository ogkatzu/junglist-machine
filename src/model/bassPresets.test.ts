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
  test('values and order', () => {
    expect(BASS_SOUND_IDS).toEqual(['deep-sub', 'rolling-reese', 'warm-bukem', 'dark-stab'])
    expect(BASS_SOUNDS['deep-sub']).toEqual({ label: 'DEEP SUB', mix: 0.1, tone: 0.2, glide: 0.2, short: false })
    expect(BASS_SOUNDS['rolling-reese']).toEqual({ label: 'ROLLING REESE', mix: 0.6, tone: 0.35, glide: 0.2, short: false })
    expect(BASS_SOUNDS['warm-bukem']).toEqual({ label: 'WARM BUKEM', mix: 0.35, tone: 0.5, glide: 0.4, short: false })
    expect(BASS_SOUNDS['dark-stab']).toEqual({ label: 'DARK STAB', mix: 0.7, tone: 0.15, glide: 0.1, short: true })
  })
})
