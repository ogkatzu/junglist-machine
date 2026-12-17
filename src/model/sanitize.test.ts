import { chopEqual } from './breakInfo'
import { emptyPattern, updateStep } from './pattern'
import { audioId, sanitizeSong } from './sanitize'
import { createSong, type Song } from './song'

const good = (): Song => {
  const s = createSong('My Tune')
  return {
    ...s,
    break: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6, id: 'abc' },
    slices: chopEqual(7.03, 16).map((x, i) => ({ ...x, kind: i % 2 ? 's' : 'k', ...(i === 3 ? { manual: true as const } : {}) })),
    patterns: { A: { ...updateStep(emptyPattern(2), 0, { slice: 3, roll: 2 }), preset: 'two-step' }, B: emptyPattern(1), C: emptyPattern(4) },
    current: 'B',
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
