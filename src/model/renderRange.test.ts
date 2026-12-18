import { expect, test } from 'vitest'
import { renderRange } from './renderRange'
import { createSong } from './song'
import { applySongAction } from '../state/songReducer'
import { amenSong, arrangedSong } from '../test/songs'

const barSec = (tempo: number) => 16 * (60 / tempo / 4)

test('no break: nothing to render', () => {
  expect(renderRange(createSong())).toEqual({ kind: 'none' })
})

test('nothing arranged: the current pattern, all its bars', () => {
  const s = applySongAction(amenSong(), { type: 'setBars', bars: 4 })
  const r = renderRange(s)
  expect(r).toEqual({ kind: 'pattern', pattern: 'A', bars: 4, seconds: expect.closeTo(4 * barSec(170), 9) })
})

test('arranged: bar 1 to the last painted bar, empty bars kept', () => {
  expect(renderRange(arrangedSong())).toEqual({ kind: 'song', fromBar: 0, bars: 3, seconds: expect.closeTo(3 * barSec(170), 9) })
})

test('loop on: just the loop', () => {
  let s = applySongAction(arrangedSong(), { type: 'setLoop', start: 16, end: 24 })
  s = applySongAction(s, { type: 'toggleLoop' })
  expect(renderRange(s)).toEqual({ kind: 'loop', fromBar: 16, bars: 8, seconds: expect.closeTo(8 * barSec(170), 9) })
})

test('a loop that is off is ignored', () => {
  const s = applySongAction(arrangedSong(), { type: 'setLoop', start: 16, end: 24 })
  expect(renderRange(s).kind).toBe('song')
})

const withBassNote = (s: ReturnType<typeof createSong>) => ({
  ...s,
  bass: { ...s.bass, patterns: { ...s.bass.patterns, A: { bars: 2 as const, notes: [{ start: 0, length: 1, row: 0, slide: false }] } } },
})

test('no break but a bass note: the bass pattern', () => {
  const s = withBassNote(createSong())
  expect(renderRange(s)).toEqual({ kind: 'pattern', pattern: 'A', bars: 2, seconds: expect.closeTo(2 * barSec(170), 9) })
})

test('no break, no bass notes: nothing', () => {
  const s = createSong()
  expect(renderRange({ ...s, bass: { ...s.bass, current: 'B' } })).toEqual({ kind: 'none' })
})

test('pattern length is the longer of the break and bass patterns', () => {
  let s = applySongAction(amenSong(), { type: 'setBars', bars: 1 })
  s = { ...s, bass: { ...s.bass, patterns: { ...s.bass.patterns, A: { bars: 4, notes: [{ start: 0, length: 1, row: 0, slide: false }] } } } }
  expect(renderRange(s)).toMatchObject({ kind: 'pattern', bars: 4 })
})

test('a bass-only arrangement renders as a song', () => {
  const s0 = withBassNote(createSong())
  const s = { ...s0, arrangement: { ...s0.arrangement, bass: s0.arrangement.bass.map((x, i) => (i < 2 ? { pattern: 'A' as const, bar: i } : x)) } }
  expect(renderRange(s)).toMatchObject({ kind: 'song', fromBar: 0, bars: 2 })
})
