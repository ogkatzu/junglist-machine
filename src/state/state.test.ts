import { renderHook, act } from '@testing-library/react'
import { chopEqual, type Slice } from '../model/breakInfo'
import { createSong } from '../model/song'
import { originalOrderPattern } from '../model/pattern'
import { initHistory, push, redo, undo } from './history'
import { songReducer } from './songReducer'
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
