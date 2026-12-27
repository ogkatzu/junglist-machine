import { chopEqual } from './breakInfo'
import { defaultBass, defaultMix, SAMPLE_START } from './bass'
import { emptyPattern, updateStep } from './pattern'
import { paintBars, setLoop, setSection, toggleLoop } from './arrangement'
import { audioId, sanitizeBassRecord, sanitizeSong } from './sanitize'
import { glideSeconds } from '../audio/bassVoice'
import { createSong, type Song } from './song'

const good = (): Song => {
  const s = createSong('My Tune')
  return {
    ...s,
    break: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6, id: 'abc' },
    slices: chopEqual(7.03, 16).map((x, i) => ({ ...x, kind: i % 2 ? 's' : 'k', ...(i === 3 ? { manual: true as const } : {}) })),
    patterns: { A: { ...updateStep(emptyPattern(2), 0, { slice: 3, roll: 2 }), preset: 'two-step' }, B: emptyPattern(1), C: emptyPattern(4) },
    current: 'B',
    arrangement: toggleLoop(setLoop(setSection(paintBars(s.arrangement, 0, 3, 'A', 2), 0, 'intro'), 0, 4)),
  }
}
const raw = (s: unknown) => JSON.parse(JSON.stringify(s))

test('a good song comes back unchanged', () => {
  expect(sanitizeSong(raw(good()))).toEqual(good())
})

test('a fresh song comes back unchanged', () => {
  expect(sanitizeSong(raw(createSong()))).toEqual(createSong())
})

test('out-of-range song settings are repaired', () => {
  const s = raw(good())
  s.tempo = 'fast'
  s.swing = 4
  s.name = 'x'.repeat(50)
  s.current = 'Z'
  s.chop = 7
  const out = sanitizeSong(s)!
  expect(out.tempo).toBe(170)
  expect(out.swing).toBe(0.3)
  expect(out.name).toHaveLength(32)
  expect(out.current).toBe('A')
  expect(out.chop).toBe(16)
  s.tempo = 999
  expect(sanitizeSong(s)!.tempo).toBe(185)
})

test('steps, slices and patterns are repaired', () => {
  const s = raw(good())
  s.patterns.A.steps[0] = { slice: 99, pitch: 40, volume: -1, length: 'x', reverse: 'yes', muted: null, roll: 9 }
  s.patterns.A.preset = 'polka'
  s.patterns.B.bars = 3
  s.slices[2].kind = 'cowbell'
  const out = sanitizeSong(s)!
  expect(out.patterns.A.steps[0]).toEqual({ slice: null, pitch: 12, volume: 0, length: 1, reverse: false, muted: false, roll: 4 })
  expect(out.patterns.A.preset).toBeUndefined()
  expect(out.patterns.B.bars).toBe(2)
  expect(out.patterns.B.steps).toHaveLength(32)
  expect(out.slices[2].kind).toBe('s')
})

test('a song that cannot be repaired is refused', () => {
  expect(sanitizeSong(null)).toBeNull()
  expect(sanitizeSong('song')).toBeNull()
  expect(sanitizeSong({ ...raw(good()), version: 2 })).toBeNull()
  const { patterns: _p, ...noPatterns } = raw(good())
  expect(sanitizeSong(noPatterns)).toBeNull()
  expect(sanitizeSong({ ...raw(good()), slices: Array.from({ length: 65 }, (_, i) => ({ start: i, end: i + 1, kind: 's' })) })).toBeNull()
})

test('audioId names bytes by their contents', async () => {
  const a = new Uint8Array([1, 2, 3]).buffer
  const b = new Uint8Array([1, 2, 4]).buffer
  expect(await audioId(a)).toBe(await audioId(new Uint8Array([1, 2, 3]).buffer))
  expect(await audioId(a)).not.toBe(await audioId(b))
  expect(await audioId(a)).toMatch(/^[0-9a-f]{64}$/)
})

test('a song saved before arranging gets an empty arrangement', () => {
  const { arrangement: _a, ...old } = raw(createSong())
  expect(sanitizeSong(old)!.arrangement).toEqual(createSong().arrangement)
})

test('a broken arrangement is repaired', () => {
  const s = raw(good())
  s.arrangement.slots = Array.from({ length: 9999 }, (_, i) => (i === 0 ? { pattern: 'Z', bar: 0 } : i === 1 ? { pattern: 'A', bar: Number.NaN } : i === 2 ? { pattern: 'B', bar: -1 } : i === 3 ? { pattern: 'C', bar: 2 } : null))
  s.arrangement.sections = [{ bar: 40, name: 'drop' }, { bar: 2, name: 'intro' }, { bar: 40, name: 'outro' }, { bar: 500, name: 'drop' }, { bar: 3, name: 'party' }]
  s.arrangement.loop = { start: 8, end: 8, on: true }
  const a = sanitizeSong(s)!.arrangement
  expect(a.slots).toHaveLength(128)
  expect(a.slots.slice(0, 4)).toEqual([null, null, null, { pattern: 'C', bar: 2 }])
  expect(a.sections).toEqual([{ bar: 2, name: 'intro' }, { bar: 40, name: 'drop' }])
  expect(a.loop).toBeNull()
  s.arrangement = 'nope'
  expect(sanitizeSong(s)!.arrangement).toEqual(createSong().arrangement)
})

describe('bass and lane mix', () => {
  const v07 = () => {
    const s = raw(good())
    delete s.bass
    delete s.mix
    delete s.arrangement.bass
    return s
  }

  test('a v0.7 save opens with an empty bass lane and the default mix', () => {
    const out = sanitizeSong(v07())!
    expect(out.bass).toEqual(defaultBass())
    expect(out.mix).toEqual(defaultMix())
    expect(out.arrangement.bass).toHaveLength(128)
    expect(out.arrangement.bass.every((x) => x === null)).toBe(true)
    expect(out.arrangement.slots).toEqual(good().arrangement.slots)
  })

  test('a save from the first v0.8 build (reese presets, MIX and TONE) opens as the 808 sub, keeping GLIDE', () => {
    const s = raw(good())
    s.bass = { sound: { preset: 'rolling-reese', mix: 0.6, tone: 0.35, glide: 0.2 }, patterns: {}, current: 'A' }
    expect(sanitizeSong(s)!.bass.sound).toEqual({ id: '808-sub', grit: 0.31, filter: 1, tail: 0.41, glide: 0.12, loop: false })
  })

  test("loads a v0.8 song's bass sound", () => {
    const s = raw(good())
    s.bass = { sound: { preset: '808-sub', grit: 0.31, tail: 0.41, glide: 0.43 }, patterns: {}, current: 'A' }
    const sound = sanitizeSong(s)!.bass.sound
    expect(sound).toEqual({ id: '808-sub', grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false })
    expect(Math.abs(glideSeconds(sound.glide) - (0.02 + 0.23 * 0.43))).toBeLessThan(0.01)
  })

  test('keeps a sample id and drops a bad one', () => {
    const withSound = (sound: unknown) => {
      const s = raw(good())
      s.bass = { sound, patterns: {}, current: 'A' }
      return sanitizeSong(s)!.bass.sound
    }
    expect(withSound({ id: 'a'.repeat(64), grit: 0.1, filter: 0.5, tail: 0.5, glide: 0.5, loop: true })).toEqual({
      id: 'a'.repeat(64), grit: 0.1, filter: 0.5, tail: 0.5, glide: 0.5, loop: true,
    })
    expect(withSound({ id: 'xyz' }).id).toBe('808-sub')
    expect(withSound({ id: '808-sub', loop: 'yes' }).loop).toBe(false)
    expect(withSound({ id: '808-sub', filter: 7 }).filter).toBe(1)
  })

  test('a song with bass comes back unchanged', () => {
    const s = good()
    const withBass: Song = {
      ...s,
      bass: {
        sound: { id: '808-sub', grit: 0.2, filter: 0.8, tail: 0.5, glide: 0.4, loop: true },
        patterns: {
          A: { bars: 2, notes: [{ start: 0, length: 3, row: 0, slide: false }, { start: 3, length: 1, row: 4, slide: true }], line: 'roller' },
          B: { bars: 1, notes: [] },
          C: { bars: 4, notes: [{ start: 60, length: 4, row: 7, slide: false }] },
        },
        current: 'C',
      },
      mix: { break: { volume: 0.5, mute: true, solo: false }, bass: { volume: 1, mute: false, solo: true } },
      arrangement: paintBars(s.arrangement, 2, 5, 'B', 1, 'bass'),
    }
    expect(sanitizeSong(raw(withBass))).toEqual(withBass)
  })

  test('garbage bass notes are dropped or clamped to a clean mono line', () => {
    const s = raw(good())
    s.bass = {
      sound: { preset: 'wobble', grit: 5, tail: -1, glide: 'x' },
      patterns: {
        A: {
          bars: 1,
          line: 'dubstep',
          notes: [
            { start: 8, length: 4, row: 2, slide: true },
            { start: 2, length: 0, row: 1, slide: false },
            { start: -1, length: 2, row: 0, slide: false },
            { start: 4, length: 2, row: 9, slide: false },
            { start: 9, length: 2, row: 3, slide: false },
            { start: 14, length: 9, row: 3.5, slide: 'yes' },
            'junk',
          ],
        },
        B: 'nope',
      },
      current: 'Q',
    }
    s.mix = { break: { volume: 3, mute: 'no', solo: true }, bass: null }
    s.arrangement.bass = [{ pattern: 'Z', bar: 0 }, { pattern: 'A', bar: 0 }]
    const out = sanitizeSong(s)!
    expect(out.bass.sound).toEqual({ id: '808-sub', grit: 1, filter: 1, tail: 0, glide: 0.26, loop: false })
    const a = out.bass.patterns.A
    expect(a.line).toBeUndefined()
    expect(a.bars).toBe(1)
    a.notes.forEach((n, i) => {
      expect(n.row).toBeGreaterThanOrEqual(0)
      expect(n.row).toBeLessThanOrEqual(7)
      expect(Number.isInteger(n.row)).toBe(true)
      expect(n.length).toBeGreaterThanOrEqual(1)
      expect(n.start).toBeGreaterThanOrEqual(0)
      expect(n.start + n.length).toBeLessThanOrEqual(16)
      expect(typeof n.slide).toBe('boolean')
      if (i > 0) expect(n.start).toBeGreaterThanOrEqual(a.notes[i - 1].start + a.notes[i - 1].length)
    })
    expect(a.notes.map((n) => n.start)).toEqual([2, 8, 9, 14])
    expect(a.notes[1]).toEqual({ start: 8, length: 1, row: 2, slide: true })
    expect(a.notes[3].length).toBe(2)
    expect(out.bass.patterns.B).toEqual({ bars: 2, notes: [] })
    expect(out.bass.current).toBe('A')
    expect(out.mix.break).toEqual({ volume: 1, mute: false, solo: true })
    expect(out.mix.bass).toEqual(defaultMix().bass)
    expect(out.arrangement.bass[0]).toBeNull()
    expect(out.arrangement.bass[1]).toEqual({ pattern: 'A', bar: 0 })
  })
})

describe('sanitizeBassRecord', () => {
  const id = 'ab'.repeat(32)
  it('drops a record with a bad id or no name', () => {
    expect(sanitizeBassRecord({ id: 'nope', name: 'X' })).toBeNull()
    expect(sanitizeBassRecord({ id, name: '' })).toBeNull()
    expect(sanitizeBassRecord({ id, name: '   ' })).toBeNull()
    expect(sanitizeBassRecord({ id })).toBeNull()
    expect(sanitizeBassRecord(null)).toBeNull()
  })
  it('clamps home to 21..60 rounded, and fine to ±50 in tens', () => {
    expect(sanitizeBassRecord({ id, name: 'X', home: 99, fine: 400 })).toMatchObject({ home: 60, fine: 50 })
    expect(sanitizeBassRecord({ id, name: 'X', home: 3, fine: -400 })).toMatchObject({ home: 21, fine: -50 })
    expect(sanitizeBassRecord({ id, name: 'X', home: 33.6, fine: 14 })).toMatchObject({ home: 34, fine: 10 })
  })
  it('uses A1 (33) when home is missing or not a number', () => {
    expect(sanitizeBassRecord({ id, name: 'X' })!.home).toBe(33)
    expect(sanitizeBassRecord({ id, name: 'X', home: 'low' })!.home).toBe(33)
  })
  it('never returns -0 for fine', () => {
    expect(Object.is(sanitizeBassRecord({ id, name: 'X', fine: -4 })!.fine, 0)).toBe(true)
  })
  it('trims a name again after cutting it', () => {
    expect(sanitizeBassRecord({ id, name: 'a'.repeat(23) + ' bcd' })!.name).toBe('a'.repeat(23))
  })
  it('fills last from SAMPLE_START, clamps it, and keeps name and addedAt tidy', () => {
    const r = sanitizeBassRecord({ id, name: ' ' + 'q'.repeat(40), last: { grit: 5, tail: 'x', loop: true }, addedAt: 'no' })!
    expect(r.last).toEqual({ ...SAMPLE_START, grit: 1, loop: true })
    expect(r.name).toBe('q'.repeat(24))
    expect(r.addedAt).toBe(0)
    expect(sanitizeBassRecord({ id, name: 'X' })!.last).toEqual(SAMPLE_START)
  })
})
