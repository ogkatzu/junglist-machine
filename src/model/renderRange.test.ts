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
