import { describe, expect, it } from 'vitest'
import { bassNameFromFile, FINE_MAX, HOME_MAX, HOME_MIN, noteName, nudgeFine, nudgeHome, sortRecords, type BassRecord } from './bassLibrary'
import { SAMPLE_START } from './bass'

const rec = (over: Partial<BassRecord> = {}): BassRecord => ({
  id: 'a'.repeat(64),
  name: 'GANG SUB',
  home: 33,
  fine: 0,
  last: { ...SAMPLE_START },
  addedAt: 1,
  ...over,
})

describe('bassNameFromFile', () => {
  it('drops the extension and a trailing key tag, and upper-cases', () => {
    expect(bassNameFromFile('Dred Bass - 4A.wav')).toBe('DRED BASS')
    expect(bassNameFromFile('Gang Sub.wav')).toBe('GANG SUB')
    expect(bassNameFromFile('x - 10B.aiff')).toBe('X')
  })
  it('does not end in a space after the cut', () => {
    expect(bassNameFromFile('a'.repeat(23) + ' bcd.wav')).toBe('A'.repeat(23))
  })
  it('cuts a long name to 24 characters', () => {
    expect(bassNameFromFile('a'.repeat(40) + '.wav')).toBe('A'.repeat(24))
  })
})

describe('noteName', () => {
  it('names MIDI notes with sharps', () => {
    expect(noteName(33)).toBe('A1')
    expect(noteName(30)).toBe('F#1')
    expect(noteName(44)).toBe('G#2')
  })
})

describe('nudges', () => {
  it('nudgeHome moves by semitones and stops at the ends', () => {
    expect(nudgeHome(rec({ home: 33 }), 2).home).toBe(35)
    expect(nudgeHome(rec({ home: HOME_MIN }), -1).home).toBe(HOME_MIN)
    expect(nudgeHome(rec({ home: HOME_MAX }), 5).home).toBe(HOME_MAX)
  })
  it('nudgeFine moves 10 per step and stops at ±50', () => {
    expect(nudgeFine(rec({ fine: 0 }), 1).fine).toBe(10)
    expect(nudgeFine(rec({ fine: 0 }), -2).fine).toBe(-20)
    expect(nudgeFine(rec({ fine: FINE_MAX }), 1).fine).toBe(FINE_MAX)
    expect(nudgeFine(rec({ fine: -FINE_MAX }), -3).fine).toBe(-FINE_MAX)
  })
  it('does not change the record it was given', () => {
    const r = rec()
    nudgeHome(r, 1)
    nudgeFine(r, 1)
    expect(r).toEqual(rec())
  })
})

describe('sortRecords', () => {
  it('sorts A–Z by name then id without mutating', () => {
    const list = [rec({ id: 'b'.repeat(64), name: 'ZED' }), rec({ id: 'd'.repeat(64), name: 'AMEN' }), rec({ id: 'c'.repeat(64), name: 'AMEN' })]
    expect(sortRecords(list).map((r) => r.id[0])).toEqual(['c', 'd', 'b'])
    expect(list[0].name).toBe('ZED')
  })
})
