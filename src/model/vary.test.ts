import { chopEqual, type Slice, type SliceKind } from './breakInfo'
import { emptyPattern, originalOrderPattern, updateStep } from './pattern'
import { mulberry32, vary } from './vary'
import { initHistory } from '../state/history'
import { songReducer } from '../state/songReducer'
import { createSong } from './song'

const KINDS: SliceKind[] = ['k', 'h', 's', 'g', 'k', 'h', 's', 'g', 'k', 'k', 's', 'g', 'h', 'k', 'c', 's']
const slices: Slice[] = chopEqual(7.03, 16).map((s, i) => ({ ...s, kind: KINDS[i] }))
const groove = () => {
  // the break in order on every other 8th, so many steps are filled
  let p = originalOrderPattern(2, slices.map((s) => s.start), 7.03, 4)
  for (let i = 2; i < 32; i += 4) p = updateStep(p, i, { slice: (i / 2) % 16 })
  return p
}

test('the same seed gives the same result', () => {
  expect(vary(groove(), slices, mulberry32(1))).toEqual(vary(groove(), slices, mulberry32(1)))
})

test('different seeds give different results', () => {
  expect(vary(groove(), slices, mulberry32(1))).not.toEqual(vary(groove(), slices, mulberry32(2)))
})

test('keeps the length, the first step of each bar and kicks on the beat', () => {
  const p = groove()
  for (let seed = 1; seed <= 20; seed++) {
    const q = vary(p, slices, mulberry32(seed))
    expect(q.steps).toHaveLength(p.steps.length)
    expect(q.steps[0]).toEqual(p.steps[0])
    expect(q.steps[16]).toEqual(p.steps[16])
    p.steps.forEach((st, i) => {
      if (i % 4 === 0 && st.slice !== null && slices[st.slice].kind === 'k') expect(q.steps[i]).toEqual(st)
    })
  }
})

test('never points at a slice that does not exist', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const q = vary(groove(), slices, mulberry32(seed))
    q.steps.forEach((st) => st.slice !== null && expect(st.slice).toBeLessThan(slices.length))
  }
})

test('a pattern with nothing to vary comes back unchanged', () => {
  const p = updateStep(emptyPattern(1), 0, { slice: 0 })
  expect(vary(p, slices, mulberry32(5))).toEqual(p)
})

test('always changes something when there are steps it may change', () => {
  const p = updateStep(updateStep(emptyPattern(1), 2, { slice: 2 }), 6, { slice: 6 })
  // a generator that always rolls high: no move is picked by chance
  expect(vary(p, slices, () => 0.99)).not.toEqual(p)
})

test('the Vary action changes the current pattern and can be undone', () => {
  const loaded = songReducer(initHistory(createSong()), {
    type: 'loadBreak',
    info: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6 },
    slices,
  })
  const varied = songReducer(loaded, { type: 'vary', seed: 3 })
  expect(varied.present.patterns.A).not.toEqual(loaded.present.patterns.A)
  expect(songReducer(varied, { type: 'undo' }).present).toBe(loaded.present)
})
