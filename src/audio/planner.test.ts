import { describe, expect, test } from 'vitest'
import { planRange, songStep, stepSound } from './planner'
import { renderRange } from '../model/renderRange'
import { stepDuration } from './hits'
import { amenSong, arrangedSong } from '../test/songs'
import { applySongAction } from '../state/songReducer'
import type { Song } from '../model/song'

const patternA = (s: Song) => s.patterns.A

describe('stepSound', () => {
  test('an unswung step plays its slice once, on time', () => {
    const s = amenSong()
    const r = stepSound(s, patternA(s), 0)
    expect(r.swing).toBe(0)
    expect(r.hits).toHaveLength(1)
    expect(r.hits[0].delay).toBe(0)
    expect(r.hits[0].hit.offset).toBeCloseTo(0)
  })

  test('an off-beat step is pushed late by the swing', () => {
    const s = { ...amenSong(), swing: 0.2 }
    expect(stepSound(s, patternA(s), 1).swing).toBeCloseTo(0.2 * stepDuration(170) * 0.5)
    expect(stepSound(s, patternA(s), 2).swing).toBe(0)
  })

  test('a roll ×3 spreads three hits over what is left of the swung step', () => {
    let s = applySongAction(amenSong(), { type: 'setStep', index: 1, patch: { roll: 3 } })
    s = { ...s, swing: 0.2 }
    const r = stepSound(s, patternA(s), 1)
    const g = (stepDuration(170) - r.swing) / 3
    expect(r.hits.map((h) => h.delay)).toEqual([0, expect.closeTo(g, 9), expect.closeTo(2 * g, 9)])
  })

  test('a muted or empty step is silent', () => {
    let s = applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { muted: true } })
    s = applySongAction(s, { type: 'setStep', index: 1, patch: { slice: null } })
    expect(stepSound(s, patternA(s), 0).hits).toEqual([])
    expect(stepSound(s, patternA(s), 1).hits).toEqual([])
  })
})

describe('songStep', () => {
  test('an empty bar is silent; a painted bar plays its own pattern', () => {
    const s = arrangedSong()
    expect(songStep(s, 1, 0)).toBeNull()
    const b = songStep(s, 2, 0)
    expect(b?.pattern).toBe(s.patterns.B)
    expect(b?.index).toBe(0)
  })

  test('a slot from a longer pattern wraps once the pattern is shortened', () => {
    let s = amenSong()
    s = applySongAction(s, { type: 'setBars', bars: 4 })
    s = applySongAction(s, { type: 'paintBars', from: 0, to: 3 })
    s = applySongAction(s, { type: 'setBars', bars: 1 })
    expect(s.arrangement.slots[3]).toEqual({ pattern: 'A', bar: 3 })
    expect(songStep(s, 3, 5)?.index).toBe(5)
  })
})

describe('planRange', () => {
  const step = stepDuration(170)

  test('a pattern: one hit per filled step, each cut by the next', () => {
    const s = { ...amenSong(), swing: 0 }
    const hits = planRange(s, renderRange(s))
    expect(hits).toHaveLength(32)
    hits.forEach((h, i) => expect(h.time).toBeCloseTo(i * step, 9))
    for (let i = 0; i < hits.length - 1; i++) expect(hits[i].end).toBeLessThanOrEqual(hits[i + 1].time + 1e-12)
  })

  test('a short LENGTH ends on its own, before the next hit', () => {
    const s = applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { length: 0.1 } })
    const [first, second] = planRange(s, renderRange(s))
    expect(first.end).toBeCloseTo(first.hit.duration / first.hit.rate, 9)
    expect(first.end).toBeLessThan(second.time)
  })

  test('a roll ×2 gives two hits half a step apart', () => {
    const s = { ...applySongAction(amenSong(), { type: 'setStep', index: 2, patch: { roll: 2 } }), swing: 0 }
    const hits = planRange(s, renderRange(s))
    expect(hits[2].time).toBeCloseTo(2 * step, 9)
    expect(hits[3].time).toBeCloseTo(2.5 * step, 9)
    expect(hits[4].time).toBeCloseTo(3 * step, 9)
  })

  test('an empty bar in the song plays nothing but still takes a bar', () => {
    const s = arrangedSong()
    const hits = planRange(s, renderRange(s))
    expect(hits).toHaveLength(17)
    expect(hits[16].time).toBeCloseTo(32 * step, 9)
    expect(hits[16].hit.offset).toBeCloseTo((7.03 / 16) * 5, 9)
  })

  test('a loop over empty bars plays nothing', () => {
    let s = applySongAction(arrangedSong(), { type: 'setLoop', start: 40, end: 48 })
    s = applySongAction(s, { type: 'toggleLoop' })
    expect(planRange(s, renderRange(s))).toEqual([])
  })
})
