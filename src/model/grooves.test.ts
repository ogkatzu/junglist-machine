import type { Slice, SliceKind } from './breakInfo'
import { dealGroove, fillGroove, GRIDS, GROOVES, parseBar, type GrooveId } from './grooves'
import { originalOrderPattern } from './pattern'
import { isProtected, mulberry32 } from './vary'

const kindsOf = (ks: string) => ks.split(' ') as SliceKind[]
const slicesOf = (ks: SliceKind[]): Slice[] => ks.map((kind, i) => ({ start: i * 0.1, end: (i + 1) * 0.1, kind }))
const amenish = slicesOf(kindsOf('k k s g h g s k k s g h g s k c'))
const brk = { durationSec: 1.6, bars: 1 }
const ROLE_PRESETS = Object.keys(GRIDS) as Exclude<GrooveId, 'amen'>[]

/** The two grid bars of a preset, parsed. */
const gridSteps = (id: Exclude<GrooveId, 'amen'>) => [...parseBar(GRIDS[id][0]), ...parseBar(GRIDS[id][1])]

test('parseBar reads roles, rests and rolls', () => {
  const bar = parseBar('K.g.S.gS..KgS.S2S3')
  expect(bar).toHaveLength(16)
  expect(bar[0]).toEqual({ role: 'k', roll: 1 })
  expect(bar[1]).toBeNull()
  expect(bar[14]).toEqual({ role: 's', roll: 2 })
  expect(bar[15]).toEqual({ role: 's', roll: 3 })
  expect(() => parseBar('K...')).toThrow()
})

test('the eight grooves, in order, with their key names', () => {
  expect(GROOVES.map((g) => g.key)).toEqual(['AMEN', '2-STEP', 'HALF', 'THINK', 'CHOP', 'GHOST', 'SPARSE', 'FILL'])
  expect(ROLE_PRESETS).toHaveLength(7)
})

test('every grid bar has 16 steps', () => {
  for (const id of ROLE_PRESETS) expect(gridSteps(id)).toHaveLength(32)
})

test('two-step first take puts the first kick and first snare on the skeleton', () => {
  const p = fillGroove('two-step', amenish, 2, brk)
  expect(p.preset).toBe('two-step')
  expect(p.steps).toHaveLength(32)
  const filled: Record<number, number> = { 0: 0, 10: 0, 16: 0, 26: 0, 4: 2, 12: 2, 20: 2, 28: 2, 23: 3, 30: 3 }
  p.steps.forEach((st, i) => expect(st.slice).toBe(i in filled ? filled[i] : null))
  expect(p.steps[23].volume).toBe(0.45)
  expect(p.steps[0].volume).toBe(0.9)
  expect(p.steps[4]).toMatchObject({ pitch: 0, reverse: false, muted: false, roll: 1, length: 1 })
})

test('hats play at 0.6, kicks and snares at 0.9', () => {
  const p = fillGroove('think', amenish, 2, brk)
  expect(p.steps[2]).toMatchObject({ slice: 4, volume: 0.6 })
  expect(p.steps[0]).toMatchObject({ slice: 0, volume: 0.9 })
  expect(p.steps[4]).toMatchObject({ slice: 2, volume: 0.9 })
})

test('fill ends in a ×4 snare roll', () => {
  const p = fillGroove('fill', amenish, 2, brk)
  expect(p.steps[28].roll).toBe(2)
  expect(p.steps[29].roll).toBe(3)
  expect(p.steps[30].roll).toBe(4)
  expect(p.steps[31].roll).toBe(4)
})

test('1 bar uses bar 1; 4 bars plays both bars twice', () => {
  const two = fillGroove('half', amenish, 2, brk)
  const one = fillGroove('half', amenish, 1, brk)
  expect(one.bars).toBe(1)
  expect(one.steps).toEqual(two.steps.slice(0, 16))
  const four = fillGroove('half', amenish, 4, brk)
  expect(four.steps).toHaveLength(64)
  expect(four.steps.slice(32)).toEqual(four.steps.slice(0, 32))
})

test('amen first take is the break in order', () => {
  const p = fillGroove('amen', amenish, 2, brk)
  expect(p.preset).toBe('amen')
  expect(p.steps).toEqual(originalOrderPattern(2, amenish.map((s) => s.start), 1.6, 1).steps)
})

test('fills every role even when kinds are missing', () => {
  const kicksOnly = slicesOf(kindsOf('k k k'))
  for (const id of ROLE_PRESETS) {
    const p = fillGroove(id, kicksOnly, 2, brk)
    gridSteps(id).forEach((g, i) => {
      if (g) expect(p.steps[i].slice, `${id} step ${i}`).not.toBeNull()
    })
  }
  // no ghost or snare: ghost falls back to the snare fallback, the first slice the kick does not use
  expect(fillGroove('two-step', kicksOnly, 2, brk).steps[23]).toMatchObject({ slice: 1, volume: 0.45 })
  // hats fall back to the first ghost
  const noHats = slicesOf(kindsOf('k s g'))
  expect(fillGroove('think', noHats, 2, brk).steps[2]).toMatchObject({ slice: 2, volume: 0.45 })
  // crash falls back to the first kick
  expect(fillGroove('sparse', slicesOf(kindsOf('s k')), 2, brk).steps[0].slice).toBe(1)
})

test('the snare never plays the kick slice when the break has more than one slice', () => {
  for (const ks of ['s s s s', 'k k k', 'h h h', 'g s']) {
    const p = fillGroove('two-step', slicesOf(kindsOf(ks)), 2, brk)
    expect(p.steps[4].slice, ks).not.toBe(p.steps[0].slice)
  }
})

test('a one-slice break fills every role with slice 0', () => {
  const one = slicesOf(['h'])
  for (const id of ROLE_PRESETS) {
    const p = fillGroove(id, one, 2, brk)
    gridSteps(id).forEach((g, i) => expect(p.steps[i].slice).toBe(g ? 0 : null))
  }
})

describe('dealing a fresh take', () => {
  const ROLE_KIND = { k: 'k', s: 's', c: 'c' } as const

  test('keeps the skeleton', () => {
    for (const id of ROLE_PRESETS) {
      const grid = gridSteps(id)
      for (let seed = 1; seed <= 40; seed++) {
        const p = dealGroove(id, amenish, 2, brk, mulberry32(seed))
        expect(p.preset).toBe(id)
        grid.forEach((g, i) => {
          if (g && g.role in ROLE_KIND) {
            const st = p.steps[i]
            expect(st.slice, `${id} seed ${seed} step ${i}`).not.toBeNull()
            expect(amenish[st.slice!].kind).toBe(ROLE_KIND[g.role as keyof typeof ROLE_KIND])
          }
        })
        expect(amenish[p.steps[0].slice!].kind).toMatch(/k|c/)
        p.steps.forEach((st, i) => {
          if (st.slice === null) return
          const near = (j: number) => grid[j]?.role === 'g'
          const allowed = grid[i] !== null || near(i - 1) || near(i + 1) || i % 2 === 1
          expect(allowed, `${id} seed ${seed} step ${i} is off the skeleton`).toBe(true)
        })
      }
    }
  })

  test('varies the take', () => {
    const takes = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) takes.add(JSON.stringify(dealGroove('ghost', amenish, 2, brk, mulberry32(seed)).steps))
    expect(takes.size).toBeGreaterThanOrEqual(2)
  })

  test('is reproducible from its seed', () => {
    expect(dealGroove('chop', amenish, 2, brk, mulberry32(9))).toEqual(dealGroove('chop', amenish, 2, brk, mulberry32(9)))
  })

  test('adds at most one roll, never on a bar start', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const p = dealGroove('two-step', amenish, 2, brk, mulberry32(seed))
      const rolled = p.steps.flatMap((st, i) => ((st.roll ?? 1) > 1 ? [i] : []))
      expect(rolled.length).toBeLessThanOrEqual(1)
      for (const i of rolled) expect(i % 16).not.toBe(0)
    }
  })

  test('amen keeps its protected steps', () => {
    const first = fillGroove('amen', amenish, 2, brk)
    for (let seed = 1; seed <= 20; seed++) {
      const p = dealGroove('amen', amenish, 2, brk, mulberry32(seed))
      first.steps.forEach((st, i) => {
        if (isProtected(i, st, amenish)) expect(p.steps[i]).toEqual(st)
      })
    }
  })
})

test('sparse fresh takes add no ghosts or rolls', () => {
  const grid = gridSteps('sparse')
  for (let seed = 1; seed <= 50; seed++) {
    const p = dealGroove('sparse', amenish, 2, brk, mulberry32(seed))
    p.steps.forEach((st, i) => {
      if (!grid[i]) expect(st.slice, `seed ${seed} step ${i}`).toBeNull()
      expect(st.roll ?? 1).toBe(1)
    })
  }
})
