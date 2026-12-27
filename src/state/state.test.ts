import { renderHook, act } from '@testing-library/react'
import { chopEqual, type Slice } from '../model/breakInfo'
import { createSong } from '../model/song'
import { SAMPLE_START, SUB_808_START } from '../model/bass'
import { originalOrderPattern } from '../model/pattern'
import { dealGroove } from '../model/grooves'
import { mulberry32 } from '../model/vary'
import { initHistory, push, redo, undo } from './history'
import { applySongAction, songReducer } from './songReducer'
import { useSong } from './useSong'

describe('history', () => {
  test('push, undo and redo round-trip', () => {
    let h = initHistory(1)
    h = push(h, 2)
    h = push(h, 3)
    expect(undo(h).present).toBe(2)
    expect(redo(undo(h)).present).toBe(3)
  })

  test('push clears the redo stack', () => {
    const h = push(undo(push(initHistory(1), 2)), 5)
    expect(h.future).toEqual([])
  })

  test('keeps at most 100 past states', () => {
    let h = initHistory(0)
    for (let i = 1; i <= 101; i++) h = push(h, i)
    expect(h.past).toHaveLength(100)
  })

  test('undo with nothing to undo returns the same history', () => {
    const h = initHistory(1)
    expect(undo(h)).toBe(h)
  })

  test('pushing the same value is a no-op', () => {
    const v = { a: 1 }
    const h = initHistory(v)
    expect(push(h, v)).toBe(h)
  })
})

const amen = () => {
  const slices: Slice[] = chopEqual(7.03, 16).map((s) => ({ ...s, kind: 's' }))
  return { type: 'loadBreak' as const, info: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6 }, slices }
}

describe('songReducer', () => {
  const loaded = () => songReducer(initHistory(createSong()), amen())

  test('loading a break sets pattern A to the break in order', () => {
    const s = loaded().present
    expect(s.break?.name).toBe('AMEN')
    expect(s.chop).toBe(16)
    expect(s.patterns.A.steps[4].slice).toBe(1)
    expect(s.current).toBe('A')
  })

  test('re-chopping 16 → 8 remaps the steps', () => {
    const h = songReducer(loaded(), { type: 'setStep', index: 1, patch: { slice: 15 } })
    const eight = chopEqual(7.03, 8).map((s) => ({ ...s, kind: 'k' as const }))
    const s = songReducer(h, { type: 'setChop', chop: 8, slices: eight }).present
    expect(s.chop).toBe(8)
    expect(s.slices).toHaveLength(8)
    expect(s.patterns.A.steps[1].slice).toBe(7)
    expect(s.patterns.A.steps.every((st) => st.slice === null || st.slice < 8)).toBe(true)
  })

  test('ejecting clears the break but keeps the patterns', () => {
    const s = songReducer(loaded(), { type: 'ejectBreak' }).present
    expect(s.break).toBeNull()
    expect(s.slices).toEqual([])
    expect(s.patterns.A.steps[4].slice).toBe(1)
  })

  test('swing is clamped to 30%', () => {
    expect(songReducer(loaded(), { type: 'setSwing', swing: 0.5 }).present.swing).toBe(0.3)
    expect(songReducer(loaded(), { type: 'setSwing', swing: -1 }).present.swing).toBe(0)
  })

  test('tempo is clamped', () => {
    expect(songReducer(loaded(), { type: 'setTempo', bpm: 186 }).present.tempo).toBe(185)
  })

  test('break length in bars recomputes the original tempo', () => {
    const s = songReducer(loaded(), { type: 'setBreakBars', bars: 2 }).present
    expect(s.break?.bars).toBe(2)
    expect(s.break?.originalTempo).toBe(68.3)
  })

  test('correcting the bar length refits the untouched break-in-order groove', () => {
    const wrong = songReducer(initHistory(createSong()), { ...amen(), info: { ...amen().info, bars: 2, originalTempo: 68.3 } })
    const s = songReducer(wrong, { type: 'setBreakBars', bars: 4 }).present
    expect(s.patterns.A).toEqual(originalOrderPattern(2, s.slices.map((x) => x.start), 7.03, 4))
  })

  test('correcting the bar length leaves an edited groove alone', () => {
    const edited = songReducer(loaded(), { type: 'setStep', index: 1, patch: { slice: 3 } })
    const s = songReducer(edited, { type: 'setBreakBars', bars: 2 }).present
    expect(s.patterns.A).toBe(edited.present.patterns.A)
  })

  test('moving a marker changes the two slices next to it', () => {
    const s = songReducer(loaded(), { type: 'moveMarker', boundary: 1, time: 0.3 }).present
    expect(s.slices[0].end).toBe(0.3)
    expect(s.slices[1].start).toBe(0.3)
  })

  test('bars and pattern choice apply to the current pattern', () => {
    let h = songReducer(loaded(), { type: 'setPattern', id: 'B' })
    h = songReducer(h, { type: 'setBars', bars: 4 })
    expect(h.present.current).toBe('B')
    expect(h.present.patterns.B.steps).toHaveLength(64)
    expect(h.present.patterns.A.steps).toHaveLength(32)
  })

  test('clearing a step empties it', () => {
    const s = songReducer(loaded(), { type: 'clearStep', index: 4 }).present
    expect(s.patterns.A.steps[4].slice).toBeNull()
  })

  test('undo after a step edit restores the step, redo brings it back', () => {
    const before = loaded()
    const edited = songReducer(before, { type: 'setStep', index: 0, patch: { reverse: true } })
    const undone = songReducer(edited, { type: 'undo' })
    expect(undone.present.patterns.A.steps[0].reverse).toBe(false)
    expect(songReducer(undone, { type: 'redo' }).present.patterns.A.steps[0].reverse).toBe(true)
  })

  test('rename trims to 32 characters and can be undone', () => {
    const h = songReducer(loaded(), { type: 'rename', name: '  ' + 'x'.repeat(40) + ' ' })
    expect(h.present.name).toBe('x'.repeat(32))
    expect(songReducer(h, { type: 'undo' }).present.name).toBe('Untitled')
    expect(songReducer(loaded(), { type: 'rename', name: '   ' }).present.name).toBe('Untitled')
  })

  test('reset opens a song with a fresh undo history', () => {
    const other = createSong('Other')
    const h = songReducer(loaded(), { type: 'reset', song: other })
    expect(h.present).toBe(other)
    expect(h.past).toEqual([])
    expect(h.future).toEqual([])
  })

  test("setting a slice's drum changes only that slice and can be undone", () => {
    const h = songReducer(loaded(), { type: 'setSliceKind', index: 3, kind: 'k' })
    expect(h.present.slices[3].kind).toBe('k')
    expect(h.present.slices[2].kind).toBe('s')
    expect(songReducer(h, { type: 'undo' }).present.slices[3].kind).toBe('s')
  })

  test('setting the drum of a slice that does not exist changes nothing', () => {
    const h = loaded()
    expect(songReducer(h, { type: 'setSliceKind', index: 99, kind: 'k' })).toBe(h)
  })

  test('pressing the drum a slice already has confirms it as set by hand', () => {
    const s = songReducer(loaded(), { type: 'setSliceKind', index: 2, kind: 's' }).present
    expect(s.slices[2]).toMatchObject({ kind: 's', manual: true })
  })

  test('setSliceKind marks the slice as set by hand', () => {
    const s = songReducer(loaded(), { type: 'setSliceKind', index: 3, kind: 'k' }).present
    expect(s.slices[3].manual).toBe(true)
    expect(s.slices[2].manual).toBeUndefined()
  })

  test('a fader released at its old value adds no undo step', () => {
    const h = loaded()
    expect(songReducer(h, { type: 'setStep', index: 0, patch: { volume: h.present.patterns.A.steps[0].volume } })).toBe(h)
  })

  test('a hand-set drum survives a re-chop when a new slice starts within 20 ms', () => {
    const h = songReducer(loaded(), { type: 'setSliceKind', index: 4, kind: 'k' })
    const old = h.present.slices[4]
    const fresh: Slice[] = chopEqual(7.03, 32).map((x) => ({ ...x, kind: 's' }))
    fresh[8] = { ...fresh[8], start: old.start + 0.01 }
    const s = songReducer(h, { type: 'setChop', chop: 32, slices: fresh }).present
    expect(s.slices[8]).toMatchObject({ kind: 'k', manual: true })
    expect(s.slices[9].kind).toBe('s')
    expect(s.slices.filter((x) => x.manual)).toHaveLength(1)
  })

  test('an untouched groove first take is laid again with the new drum', () => {
    // all slices guessed as snares: 2-STEP has no real kick
    const h = songReducer(loaded(), { type: 'groove', id: 'two-step', seed: 1 })
    const s = songReducer(h, { type: 'setSliceKind', index: 5, kind: 'k' }).present
    expect(s.patterns.A.steps[0].slice).toBe(5)
  })

  test('an edited groove is left alone when a drum changes', () => {
    let h = songReducer(loaded(), { type: 'groove', id: 'two-step', seed: 1 })
    h = songReducer(h, { type: 'setStep', index: 0, patch: { slice: 9 } })
    const s = songReducer(h, { type: 'setSliceKind', index: 5, kind: 'k' }).present
    expect(s.patterns.A.steps[0].slice).toBe(9)
  })
})

describe('groove presets', () => {
  const KINDS = 'k k s g h g s k k s g h g s k c'.split(' ') as Slice['kind'][]
  const mixed = () => {
    const slices: Slice[] = chopEqual(7.03, 16).map((s, i) => ({ ...s, kind: KINDS[i] }))
    return { type: 'loadBreak' as const, info: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6 }, slices }
  }
  const loaded = () => songReducer(initHistory(createSong()), mixed())

  test('a groove writes the preset into the current pattern', () => {
    const s = songReducer(loaded(), { type: 'groove', id: 'two-step', seed: 1 }).present
    expect(s.patterns.A.preset).toBe('two-step')
    expect(s.slices[s.patterns.A.steps[4].slice!].kind).toBe('s')
  })

  test('pressing the same groove again deals a take', () => {
    const h = songReducer(loaded(), { type: 'groove', id: 'two-step', seed: 1 })
    const s = songReducer(h, { type: 'groove', id: 'two-step', seed: 7 }).present
    expect(s.patterns.A).toEqual(dealGroove('two-step', s.slices, 2, s.break!, mulberry32(7)))
    expect(s.patterns.A.preset).toBe('two-step')
  })

  test('a groove is one undo step and undo restores the lamp', () => {
    const before = loaded()
    const first = songReducer(before, { type: 'groove', id: 'two-step', seed: 1 })
    const dealt = songReducer(first, { type: 'groove', id: 'two-step', seed: 3 })
    expect(undo(dealt).present.patterns.A).toEqual(first.present.patterns.A)
    expect(undo(dealt).present.patterns.A.preset).toBe('two-step')
    expect(undo(undo(dealt)).present.patterns.A).toEqual(before.present.patterns.A)
    expect(undo(undo(dealt)).present.patterns.A.preset).toBeUndefined()
  })

  test('a groove without a break does nothing', () => {
    const s = createSong()
    expect(applySongAction(s, { type: 'groove', id: 'half', seed: 1 })).toBe(s)
  })

  test('a groove after re-chopping only uses existing slices', () => {
    const eight = chopEqual(7.03, 8).map((s, i) => ({ ...s, kind: KINDS[i] }))
    const h = songReducer(loaded(), { type: 'setChop', chop: 8, slices: eight })
    for (const id of ['chop', 'think', 'amen'] as const) {
      const s = songReducer(h, { type: 'groove', id, seed: 5 }).present
      expect(s.patterns.A.steps.every((st) => st.slice === null || st.slice < 8)).toBe(true)
    }
  })

  test('a groove keeps the pattern length', () => {
    const h = songReducer(loaded(), { type: 'setBars', bars: 4 })
    expect(songReducer(h, { type: 'groove', id: 'half', seed: 1 }).present.patterns.A.steps).toHaveLength(64)
  })

  test('correcting the break length refits an untouched AMEN groove', () => {
    const h = songReducer(loaded(), { type: 'groove', id: 'amen', seed: 1 })
    const s = songReducer(h, { type: 'setBreakBars', bars: 2 }).present
    const starts = s.slices.map((x) => x.start)
    expect(s.patterns.A.steps).toEqual(originalOrderPattern(2, starts, 7.03, 2).steps)
    expect(s.patterns.A.preset).toBe('amen')
  })

  test('a groove only touches the current pattern', () => {
    const h = loaded()
    const s = songReducer(h, { type: 'groove', id: 'ghost', seed: 1 }).present
    expect(s.patterns.B).toBe(h.present.patterns.B)
  })

  test('the lamp survives re-chopping, bar changes and vary', () => {
    let h = songReducer(loaded(), { type: 'groove', id: 'fill', seed: 1 })
    h = songReducer(h, { type: 'setChop', chop: 8, slices: chopEqual(7.03, 8).map((s, i) => ({ ...s, kind: KINDS[i] })) })
    h = songReducer(h, { type: 'setBars', bars: 4 })
    h = songReducer(h, { type: 'vary', seed: 2 })
    expect(h.present.patterns.A.preset).toBe('fill')
  })
})

describe('useSong', () => {
  test('exposes the song, dispatch and undo availability', () => {
    const { result } = renderHook(() => useSong())
    expect(result.current.canUndo).toBe(false)
    act(() => result.current.dispatch({ type: 'setTempo', bpm: 160 }))
    expect(result.current.song.tempo).toBe(160)
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.dispatch({ type: 'undo' }))
    expect(result.current.song.tempo).toBe(170)
    expect(result.current.canRedo).toBe(true)
  })
})

describe('arrange actions', () => {
  const fresh = () => songReducer(initHistory(createSong()), { type: 'setPattern', id: 'B' })
  const slot = (h: ReturnType<typeof fresh>, i: number) => h.present.arrangement.slots[i]

  test('painting uses the current pattern and its length, and one undo takes it all back', () => {
    let h = songReducer(fresh(), { type: 'setBars', bars: 4 })
    h = songReducer(h, { type: 'paintBars', from: 2, to: 2 })
    expect([2, 3, 4, 5].map((i) => slot(h, i))).toEqual([0, 1, 2, 3].map((bar) => ({ pattern: 'B', bar })))
    h = songReducer(h, { type: 'undo' })
    expect(h.present.arrangement.slots.every((x) => x === null)).toBe(true)
  })

  test('painting what is already there adds no undo step', () => {
    const h = songReducer(fresh(), { type: 'paintBars', from: 0, to: 0 })
    expect(songReducer(h, { type: 'paintBars', from: 0, to: 0 })).toBe(h)
  })

  test('clearing, sections and the loop can each be undone', () => {
    const base = songReducer(fresh(), { type: 'paintBars', from: 0, to: 3 })
    for (const a of [
      { type: 'clearBars', from: 0, to: 1 },
      { type: 'setSection', bar: 0, name: 'intro' },
      { type: 'setLoop', start: 0, end: 4 },
    ] as const) {
      const h = songReducer(base, a)
      expect(h.present.arrangement).not.toEqual(base.present.arrangement)
      expect(songReducer(h, { type: 'undo' }).present.arrangement).toEqual(base.present.arrangement)
    }
    const looped = songReducer(base, { type: 'setLoop', start: 0, end: 4 })
    const on = songReducer(looped, { type: 'toggleLoop' })
    expect(on.present.arrangement.loop!.on).toBe(true)
    expect(songReducer(on, { type: 'undo' }).present.arrangement.loop!.on).toBe(false)
  })
})

describe('bass and lane mix actions', () => {
  const run = (...actions: Parameters<typeof applySongAction>[1][]) => actions.reduce(applySongAction, createSong())
  const bassA = (s: ReturnType<typeof createSong>) => s.bass.patterns[s.bass.current]

  test('addBassNote, resizeBassNote, toggleBassSlide, deleteBassNote edit the current bass pattern', () => {
    let s = run({ type: 'addBassNote', start: 4, row: 2 })
    expect(bassA(s).notes).toEqual([{ start: 4, length: 1, row: 2, slide: false }])
    s = applySongAction(s, { type: 'resizeBassNote', index: 0, length: 3 })
    expect(bassA(s).notes[0].length).toBe(3)
    s = applySongAction(s, { type: 'toggleBassSlide', index: 0 })
    expect(bassA(s).notes[0].slide).toBe(true)
    s = applySongAction(s, { type: 'deleteBassNote', index: 0 })
    expect(bassA(s).notes).toEqual([])
  })

  test('bass edits never touch the break patterns', () => {
    const s0 = createSong()
    const s = applySongAction(s0, { type: 'addBassNote', start: 0, row: 0 })
    expect(s.patterns).toBe(s0.patterns)
  })

  test('setBassPattern switches the bass pattern only; the same id is a no-op', () => {
    const s0 = createSong()
    const s = applySongAction(s0, { type: 'setBassPattern', id: 'B' })
    expect(s.bass.current).toBe('B')
    expect(s.current).toBe('A')
    const h = initHistory(s0)
    expect(songReducer(h, { type: 'setBassPattern', id: 'A' })).toBe(h)
  })

  test('bassLine fills the current bass pattern to its bars', () => {
    const s = run({ type: 'setBassBars', bars: 4 }, { type: 'bassLine', id: 'roller' })
    expect(bassA(s).bars).toBe(4)
    expect(bassA(s).line).toBe('roller')
    expect(bassA(s).notes.some((n) => n.start >= 48)).toBe(true)
  })

  test('setBassSound moves faders, clamped and rounded; filter and loop too', () => {
    let s = run({ type: 'setBassSound', patch: { grit: 0.9 } })
    s = applySongAction(s, { type: 'setBassSound', patch: { tail: 1.7, glide: 0.333, filter: 0.456, loop: true } })
    expect(s.bass.sound).toEqual({ id: '808-sub', grit: 0.9, filter: 0.46, tail: 1, glide: 0.33, loop: true })
    expect(applySongAction(s, { type: 'setBassSound', patch: { tail: 1 } })).toBe(s)
  })

  test('bassSound sets id and values, and is a no-op for the same id', () => {
    const id = 'b'.repeat(64)
    const values = { grit: 0.2, filter: 0.5, tail: 0.6, glide: 0.7, loop: true }
    const s = run({ type: 'bassSound', id, values })
    expect(s.bass.sound).toEqual({ id, ...values })
    expect(applySongAction(s, { type: 'bassSound', id, values: { ...values, grit: 0.9 } })).toBe(s)
    expect(applySongAction(s, { type: 'bassSound', id: '808-sub', values: SUB_808_START }).bass.sound).toEqual({ id: '808-sub', ...SUB_808_START })
  })

  test('resetBassSound restores the start settings for the current sound', () => {
    const id = 'c'.repeat(64)
    let s = run({ type: 'bassSound', id, values: { grit: 1, filter: 0, tail: 0, glide: 1, loop: true } })
    expect(applySongAction(s, { type: 'resetBassSound' }).bass.sound).toEqual({ id, ...SAMPLE_START })
    s = run({ type: 'setBassSound', patch: { grit: 0.9, loop: true } })
    expect(applySongAction(s, { type: 'resetBassSound' }).bass.sound).toEqual({ id: '808-sub', ...SUB_808_START })
  })

  test('bass sound edits are undoable', () => {
    const id = 'd'.repeat(64)
    const h = [
      { type: 'bassSound', id, values: SAMPLE_START },
      { type: 'setBassSound', patch: { grit: 0.9 } },
      { type: 'resetBassSound' },
    ] as const
    let state = initHistory(createSong('t'))
    const seen = [state.present.bass.sound]
    for (const a of h) {
      state = songReducer(state, a)
      seen.push(state.present.bass.sound)
    }
    expect(seen[3]).toEqual({ id, ...SAMPLE_START })
    for (let i = 2; i >= 0; i--) {
      state = songReducer(state, { type: 'undo' })
      expect(state.present.bass.sound).toEqual(seen[i])
    }
  })

  test('paintBassBars and clearBassBars use the bass row and the current bass pattern', () => {
    let s = run({ type: 'setBassPattern', id: 'C' }, { type: 'setBassBars', bars: 1 }, { type: 'paintBassBars', from: 2, to: 3 })
    expect(s.arrangement.bass.slice(2, 4)).toEqual([{ pattern: 'C', bar: 0 }, { pattern: 'C', bar: 0 }])
    expect(s.arrangement.slots.every((x) => x === null)).toBe(true)
    s = applySongAction(s, { type: 'clearBassBars', from: 2, to: 2 })
    expect(s.arrangement.bass[2]).toBeNull()
  })

  test('setLaneMix patches one lane, volume clamped; no change is a no-op', () => {
    let s = run({ type: 'setLaneMix', lane: 'bass', patch: { mute: true, volume: 3 } })
    expect(s.mix.bass).toEqual({ volume: 1, mute: true, solo: false })
    expect(s.mix.break).toEqual(createSong().mix.break)
    expect(applySongAction(s, { type: 'setLaneMix', lane: 'bass', patch: { mute: true } })).toBe(s)
    s = applySongAction(s, { type: 'setLaneMix', lane: 'break', patch: { solo: true } })
    expect(s.mix.break.solo).toBe(true)
  })

  test('undo after addBassNote restores the empty pattern', () => {
    let h = initHistory(createSong())
    h = songReducer(h, { type: 'addBassNote', start: 0, row: 0 })
    h = songReducer(h, { type: 'undo' })
    expect(bassA(h.present).notes).toEqual([])
  })

  test('shrinking bars 4 → 1 and then undo brings every note back', () => {
    let h = initHistory(createSong())
    h = songReducer(h, { type: 'setBassBars', bars: 4 })
    for (const start of [0, 20, 37, 50, 63]) h = songReducer(h, { type: 'addBassNote', start, row: 3 })
    const before = bassA(h.present)
    h = songReducer(h, { type: 'setBassBars', bars: 1 })
    expect(bassA(h.present).notes).toHaveLength(1)
    h = songReducer(h, { type: 'undo' })
    expect(bassA(h.present)).toEqual(before)
    expect(bassA(h.present).notes.map((n) => n.start)).toEqual([0, 20, 37, 50, 63])
  })
})
