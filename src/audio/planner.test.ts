import { describe, expect, test } from 'vitest'
import { bassAtStep, laneGain, planBass, planRange, songStep, stepSound } from './planner'
import { renderRange } from '../model/renderRange'
import { stepDuration } from './hits'
import { amenSong, arrangedSong } from '../test/songs'
import { applySongAction } from '../state/songReducer'
import { createSong, type Song } from '../model/song'
import type { BassNote } from '../model/bass'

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

describe('laneGain', () => {
  test('mute, solo and volume', () => {
    const s = createSong()
    expect(laneGain(s, 'break')).toBe(0.8)
    const bassSolo = applySongAction(s, { type: 'setLaneMix', lane: 'bass', patch: { solo: true } })
    expect(laneGain(bassSolo, 'break')).toBe(0)
    expect(laneGain(bassSolo, 'bass')).toBe(0.8)
    const both = applySongAction(bassSolo, { type: 'setLaneMix', lane: 'break', patch: { solo: true, volume: 0.5 } })
    expect(laneGain(both, 'break')).toBe(0.5)
    expect(laneGain(both, 'bass')).toBe(0.8)
    const muted = applySongAction(s, { type: 'setLaneMix', lane: 'break', patch: { mute: true } })
    expect(laneGain(muted, 'break')).toBe(0)
  })
})

describe('bass planning', () => {
  const step = stepDuration(170)
  const bassSong = (notes: BassNote[], bars: 1 | 2 | 4 = 2): Song => {
    const s = { ...createSong(), swing: 0 }
    return { ...s, bass: { ...s.bass, patterns: { ...s.bass.patterns, A: { bars, notes } } } }
  }
  const note = (start: number, length: number, row = 0, slide = false): BassNote => ({ start, length, row, slide })

  test('planBass: one note in a pattern range', () => {
    const s = bassSong([note(0, 4)])
    const r = renderRange(s)
    expect(planBass(s, r)).toEqual([{ time: 0, end: expect.closeTo(4 * 60 / 170 / 4, 9), midi: 33, slideFrom: null, short: false }])
  })

  test('swing pushes an off-beat note late; its end stays on the grid', () => {
    const s = { ...bassSong([note(1, 2)]), swing: 0.2 }
    const [e] = planBass(s, renderRange(s))
    expect(e.time).toBeCloseTo(step + 0.2 * step * 0.5, 9)
    expect(e.end).toBeCloseTo(3 * step, 9)
  })

  test('a DARK STAB sound marks notes short', () => {
    const s = applySongAction(bassSong([note(0, 4)]), { type: 'bassSound', id: 'dark-stab' })
    expect(planBass(s, renderRange(s))[0].short).toBe(true)
  })

  test('slide glides from a note that ends where it starts; not after a rest', () => {
    const s = bassSong([note(0, 2, 0), note(2, 2, 4, true), note(6, 2, 7, true)])
    const ev = planBass(s, renderRange(s))
    expect(ev.map((e) => e.slideFrom)).toEqual([null, 33, null])
  })

  test('a slide note at step 0 glides from the last note on the second pass only', () => {
    const s = bassSong([note(0, 4, 0, true), note(12, 4, 4)], 1)
    const range = { kind: 'pattern' as const, pattern: 'A' as const, bars: 2, seconds: 2 * 16 * step }
    const ev = planBass(s, range)
    expect(ev).toHaveLength(4)
    expect(ev[0].slideFrom).toBeNull()
    expect(ev[2].time).toBeCloseTo(16 * step, 9)
    expect(ev[2].slideFrom).toBe(40)
    ev.forEach((e) => expect(e.end).toBeGreaterThan(e.time))
  })

  test('bassAtStep: notes starting on that 16th, slide read across the loop seam', () => {
    const s = bassSong([note(0, 4, 0, true), note(12, 4, 4)], 1)
    const p = s.bass.patterns.A
    expect(bassAtStep(s, p, 1)).toEqual([])
    expect(bassAtStep(s, p, 12)).toEqual([{ time: 0, end: expect.closeTo(4 * step, 9), midi: 40, slideFrom: null, short: false }])
    expect(bassAtStep(s, p, 0)[0].slideFrom).toBe(40)
  })

  test('song range: reads the bass row bar by bar; a note is cut where its pattern stops', () => {
    let s = bassSong([note(0, 32, 2)])
    s = applySongAction(s, { type: 'paintBassBars', from: 0, to: 1 })
    s = applySongAction(s, { type: 'paintBassBars', from: 4, to: 4 })
    s = { ...s, arrangement: { ...s.arrangement, bass: s.arrangement.bass.map((x, i) => (i === 5 ? null : x)) } }
    const ev = planBass(s, renderRange(s))
    expect(ev).toHaveLength(2)
    expect(ev[0]).toMatchObject({ time: 0, midi: 36 })
    expect(ev[0].end).toBeCloseTo(32 * step, 9)
    expect(ev[1].time).toBeCloseTo(64 * step, 9)
    expect(ev[1].end).toBeCloseTo(80 * step, 9)
  })

  test('a muted bass lane plans nothing', () => {
    const s = applySongAction(bassSong([note(0, 4)]), { type: 'setLaneMix', lane: 'bass', patch: { mute: true } })
    expect(planBass(s, renderRange(s))).toEqual([])
  })

  test('no break, bass notes: no hits, the bass plays', () => {
    const s = bassSong([note(0, 4)])
    expect(planRange(s, renderRange(s))).toEqual([])
    expect(planBass(s, renderRange(s))).toHaveLength(1)
  })
})

describe('planRange with lane mix', () => {
  test('break hits carry the lane volume', () => {
    const s = { ...amenSong(), swing: 0 }
    const hits = planRange(s, renderRange(s))
    expect(hits[0].hit.gain).toBeCloseTo(0.9 * 0.8, 9)
  })

  test('bass soloed: break bars with no bass give no break hits', () => {
    let s = arrangedSong()
    s = applySongAction(s, { type: 'setLaneMix', lane: 'bass', patch: { solo: true } })
    expect(planRange(s, renderRange(s))).toEqual([])
  })

  test('a pattern range longer than the break pattern repeats the break', () => {
    let s = { ...applySongAction(amenSong(), { type: 'setBars', bars: 1 }), swing: 0 }
    s = { ...s, bass: { ...s.bass, patterns: { ...s.bass.patterns, A: { bars: 2, notes: [{ start: 0, length: 1, row: 0, slide: false }] } } } }
    const hits = planRange(s, renderRange(s))
    expect(hits).toHaveLength(32)
    expect(hits[16].hit.offset).toBeCloseTo(hits[0].hit.offset, 9)
  })
})
