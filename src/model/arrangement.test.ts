import { ARRANGE_BARS, clearBars, emptyArrangement, firstBar, lastPaintedBar, nextBar, nextSection, paintBars, setLoop, setSection, slotStep, toggleLoop, laneSlots } from './arrangement'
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

describe('the playhead moves bar by bar', () => {
  const painted = paintBars(emptyArrangement(), 0, 0, 'A', 4) // bars 0–3
  test('from bar 1 to the last painted bar, then the end', () => {
    expect(firstBar(painted)).toBe(0)
    expect(nextBar(painted, 0)).toBe(1)
    expect(nextBar(painted, 3)).toBeNull()
  })
  test('with the loop on it starts at the loop and wraps', () => {
    const a = toggleLoop(setLoop(painted, 4, 6))
    expect(firstBar(a)).toBe(4)
    expect(nextBar(a, 4)).toBe(5)
    expect(nextBar(a, 5)).toBe(4)
  })
  test('a loop turned on while playing elsewhere goes to its start at the next bar', () => {
    const a = toggleLoop(setLoop(painted, 8, 12))
    expect(nextBar(a, 2)).toBe(8)
    expect(nextBar(a, 20)).toBe(8)
  })
  test('a loop turned off carries on from where the playhead is', () => {
    const a = setLoop(paintBars(painted, 0, 15, 'A', 4), 4, 6)
    expect(nextBar(a, 5)).toBe(6)
  })
  test('nothing painted and no loop has nothing to play', () => {
    expect(firstBar(emptyArrangement())).toBeNull()
  })
})

test('a slot plays its bar of the pattern, wrapped to the pattern length', () => {
  expect(slotStep({ pattern: 'A', bar: 3 }, 2, 5)).toBe(21)
  expect(slotStep({ pattern: 'A', bar: 1 }, 4, 0)).toBe(16)
})

describe('bass row', () => {
  test('an empty arrangement has a silent bass row', () => {
    const a = emptyArrangement()
    expect(a.bass).toHaveLength(128)
    expect(a.bass.every((s) => s === null)).toBe(true)
  })
  test('painting the bass lane leaves the break row alone, and back', () => {
    const a = paintBars(emptyArrangement(), 0, 0, 'B', 2, 'bass')
    expect(a.bass[0]).toEqual({ pattern: 'B', bar: 0 })
    expect(a.slots.every((s) => s === null)).toBe(true)
    const b = paintBars(a, 4, 4, 'A', 1)
    expect(b.bass).toBe(a.bass)
    expect(laneSlots(b, 'break')[4]).toEqual({ pattern: 'A', bar: 0 })
    expect(laneSlots(b, 'bass')).toBe(b.bass)
  })
  test('clearing the bass lane leaves the break row alone', () => {
    let a = paintBars(emptyArrangement(), 0, 3, 'A', 1)
    a = paintBars(a, 0, 3, 'A', 1, 'bass')
    const c = clearBars(a, 0, 3, 'bass')
    expect(c.bass.every((s) => s === null)).toBe(true)
    expect(c.slots).toBe(a.slots)
  })
  test('the last painted bar reads both rows', () => {
    const a = paintBars(emptyArrangement(), 9, 9, 'A', 1, 'bass')
    expect(lastPaintedBar(a)).toBe(9)
    expect(firstBar(a)).toBe(0)
    expect(nextBar(a, 8)).toBe(9)
    expect(nextBar(a, 9)).toBeNull()
  })
})
