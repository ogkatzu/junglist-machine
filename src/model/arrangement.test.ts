import { ARRANGE_BARS, clearBars, emptyArrangement, lastPaintedBar, nextSection, paintBars, setLoop, setSection, slotStep, songTick, toggleLoop } from './arrangement'
import { createSong } from './song'

const slots = (a: ReturnType<typeof emptyArrangement>, from: number, to: number) =>
  a.slots.slice(from, to + 1).map((s) => (s ? `${s.pattern}${s.bar}` : '-'))

test('an empty arrangement has 128 silent bars, no sections, no loop', () => {
  const a = emptyArrangement()
  expect(ARRANGE_BARS).toBe(128)
  expect(a.slots).toHaveLength(128)
  expect(a.slots.every((s) => s === null)).toBe(true)
  expect(a.sections).toEqual([])
  expect(a.loop).toBeNull()
  expect(createSong().arrangement).toEqual(emptyArrangement())
})

describe('paintBars', () => {
  test('a press paints a whole pattern from there', () => {
    expect(slots(paintBars(emptyArrangement(), 4, 4, 'A', 2), 3, 6)).toEqual(['-', 'A0', 'A1', '-'])
  })
  test('a drag rounds up to whole patterns, bars repeating', () => {
    expect(slots(paintBars(emptyArrangement(), 0, 2, 'A', 2), 0, 4)).toEqual(['A0', 'A1', 'A0', 'A1', '-'])
  })
  test('painting stops at bar 128', () => {
    const a = paintBars(emptyArrangement(), 126, 126, 'C', 4)
    expect(slots(a, 125, 127)).toEqual(['-', 'C0', 'C1'])
    expect(a.slots).toHaveLength(128)
  })
  test('a reversed drag paints the same range', () => {
    expect(slots(paintBars(emptyArrangement(), 3, 0, 'B', 1), 0, 4)).toEqual(['B0', 'B0', 'B0', 'B0', '-'])
  })
  test('overwrites another pattern; the same content is the same object', () => {
    const a = paintBars(emptyArrangement(), 0, 0, 'B', 1)
    expect(slots(paintBars(a, 0, 0, 'A', 1), 0, 0)).toEqual(['A0'])
    expect(paintBars(a, 0, 0, 'B', 1)).toBe(a)
  })
})

test('clearBars silences a range; clearing silence changes nothing', () => {
  const a = paintBars(emptyArrangement(), 0, 3, 'A', 4)
  expect(slots(clearBars(a, 1, 2), 0, 3)).toEqual(['A0', '-', '-', 'A3'])
  const e = emptyArrangement()
  expect(clearBars(e, 0, 5)).toBe(e)
})

test('sections stay sorted, one per bar; null removes', () => {
  let a = setSection(emptyArrangement(), 16, 'drop')
  a = setSection(a, 0, 'intro')
  a = setSection(a, 16, 'breakdown')
  expect(a.sections).toEqual([
    { bar: 0, name: 'intro' },
    { bar: 16, name: 'breakdown' },
  ])
  expect(setSection(a, 0, null).sections).toEqual([{ bar: 16, name: 'breakdown' }])
  expect(setSection(a, 0, 'intro')).toBe(a)
  expect(setSection(a, 999, 'intro')).toBe(a)
})

test('section names cycle INTRO → DROP → BREAKDOWN → OUTRO → none', () => {
  expect([null, 'intro', 'drop', 'breakdown', 'outro'].map((n) => nextSection(n as never))).toEqual(['intro', 'drop', 'breakdown', 'outro', null])
})

test('the loop range is ordered, clamped, and keeps on/off', () => {
  const a = setLoop(emptyArrangement(), 8, 4)
  expect(a.loop).toEqual({ start: 4, end: 8, on: false })
  expect(setLoop(a, -5, 500).loop).toEqual({ start: 0, end: 128, on: false })
  const on = toggleLoop(a)
  expect(on.loop!.on).toBe(true)
  expect(setLoop(on, 0, 2).loop).toEqual({ start: 0, end: 2, on: true })
  expect(setLoop(a, 4, 4)).toBe(a)
  const e = emptyArrangement()
  expect(toggleLoop(e)).toBe(e)
})

test('lastPaintedBar', () => {
  expect(lastPaintedBar(emptyArrangement())).toBe(-1)
  expect(lastPaintedBar(paintBars(emptyArrangement(), 9, 9, 'A', 2))).toBe(10)
})

describe('songTick', () => {
  const painted = paintBars(emptyArrangement(), 0, 0, 'A', 4)
  test('plays from bar 1 to the last painted bar, then ends', () => {
    expect(songTick(painted, 0)).toEqual({ bar: 0, step: 0 })
    expect(songTick(painted, 63)).toEqual({ bar: 3, step: 15 })
    expect(songTick(painted, 64)).toBeNull()
  })
  test('with the loop on, it starts at the loop and wraps', () => {
    const a = toggleLoop(setLoop(painted, 4, 6))
    expect(songTick(a, 0)).toEqual({ bar: 4, step: 0 })
    expect(songTick(a, 31)).toEqual({ bar: 5, step: 15 })
    expect(songTick(a, 32)).toEqual({ bar: 4, step: 0 })
  })
  test('a loop that is off is ignored', () => {
    expect(songTick(setLoop(painted, 4, 6), 0)).toEqual({ bar: 0, step: 0 })
  })
  test('nothing painted and no loop has nothing to play', () => {
    expect(songTick(emptyArrangement(), 0)).toBeNull()
  })
})

test('a slot plays its bar of the pattern, wrapped to the pattern length', () => {
  expect(slotStep({ pattern: 'A', bar: 3 }, 2, 5)).toBe(21)
  expect(slotStep({ pattern: 'A', bar: 1 }, 4, 0)).toBe(16)
})
