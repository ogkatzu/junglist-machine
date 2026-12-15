import type { Slice, SliceKind } from './breakInfo'
import {
  emptyStep,
  originalOrderPattern,
  STEPS_PER_BAR,
  type GrooveId,
  type Pattern,
  type PatternBars,
  type Roll,
  type Step,
} from './pattern'
import { isProtected } from './vary'

export type { GrooveId } from './pattern'

/** The drum role a grid step asks for; the loaded break's slices of that kind fill it. */
export type Role = SliceKind

export const GROOVES: { id: GrooveId; key: string; name: string }[] = [
  { id: 'amen', key: 'AMEN', name: 'Amen as-is' },
  { id: 'two-step', key: '2-STEP', name: 'Two-step roller' },
  { id: 'half', key: 'HALF', name: 'Halftime' },
  { id: 'think', key: 'THINK', name: 'Think-style shuffle' },
  { id: 'chop', key: 'CHOP', name: 'Choppage' },
  { id: 'ghost', key: 'GHOST', name: 'Ghost roller' },
  { id: 'sparse', key: 'SPARSE', name: 'Breakdown' },
  { id: 'fill', key: 'FILL', name: 'Drop fill' },
]

/**
 * Two bars per preset, 16 steps a bar. K kick, S snare, g ghost, H hat, C crash, . rest;
 * a digit after a role is that step's roll.
 */
export const GRIDS: Record<Exclude<GrooveId, 'amen'>, [string, string]> = {
  'two-step': ['K...S.....K.S...', 'K...S..g..K.S.g.'],
  half: ['K.......S.......', 'K.....K.S.....g.'],
  think: ['K.HgS.H.K.HgS.Hg', 'K.HgS.H.K.HgSgHg'],
  chop: ['K.g.S.gSK.KgS.gK', 'K.g.S.gS..KgS.S2S3'],
  ghost: ['K.g.S..g.gK.S.g.', 'K.g.S..g.gK.Sgg2.'],
  sparse: ['C...............', '........S.......'],
  fill: ['K...S.....K.S...', 'K...S.S.SgS.S2S3S4S4'],
}

type GridStep = { role: Role; roll: Roll } | null

const ROLE_CHARS: Record<string, Role> = { K: 'k', S: 's', g: 'g', H: 'h', C: 'c' }

export function parseBar(bar: string): GridStep[] {
  const out: GridStep[] = []
  for (const ch of bar) {
    if (ch === '.') out.push(null)
    else if (ch in ROLE_CHARS) out.push({ role: ROLE_CHARS[ch], roll: 1 })
    else if (/[1-4]/.test(ch) && out.length > 0 && out[out.length - 1]) out[out.length - 1] = { ...out[out.length - 1]!, roll: Number(ch) as Roll }
    else throw new Error(`Bad groove grid character "${ch}" in ${bar}`)
  }
  if (out.length !== STEPS_PER_BAR) throw new Error(`A groove bar needs ${STEPS_PER_BAR} steps, got ${out.length}: ${bar}`)
  return out
}

/** The break's length and bar count, to lay out the AMEN preset. */
export interface BreakShape {
  durationSec: number
  bars: number
}

const VOLUME: Record<Role, number> = { k: 0.9, s: 0.9, c: 0.9, g: 0.45, h: 0.6 }
const GHOST_VOLUME = 0.45

const firstOf = (slices: Slice[], kind: SliceKind): number | undefined => {
  const i = slices.findIndex((s) => s.kind === kind)
  return i < 0 ? undefined : i
}

/** The slice and volume a role plays, falling back to the nearest kind the break has. */
function roleSlice(role: Role, slices: Slice[], rand?: () => number): { slice: number; volume: number } {
  const kick = firstOf(slices, 'k') ?? 0
  // the snare never borrows the kick's slice, so a badly guessed break still has two drums
  const own = slices.flatMap((s, i) => (s.kind === role && !(role === 's' && i === kick && slices.length > 1) ? [i] : []))
  if (own.length) {
    const slice = rand ? own[Math.min(own.length - 1, Math.floor(rand() * own.length))] : own[0]
    return { slice, volume: VOLUME[role] }
  }
  const other = (ok: (s: Slice) => boolean) => slices.findIndex((s, i) => i !== kick && ok(s))
  const snare = () => {
    for (const i of [other((s) => s.kind === 's'), other((s) => s.kind !== 'k'), other(() => true)]) if (i >= 0) return i
    return 0
  }
  switch (role) {
    case 'k':
      return { slice: kick, volume: VOLUME.k }
    case 's':
      return { slice: snare(), volume: VOLUME.s }
    case 'c':
      return { slice: kick, volume: VOLUME.c }
    case 'g':
      return { slice: snare(), volume: GHOST_VOLUME }
    case 'h':
      return { slice: firstOf(slices, 'g') ?? snare(), volume: GHOST_VOLUME }
  }
}

/** The preset's grid at the pattern's length: bar 1 only, as written, or written twice. */
function gridFor(id: Exclude<GrooveId, 'amen'>, bars: PatternBars): GridStep[] {
  const two = [...parseBar(GRIDS[id][0]), ...parseBar(GRIDS[id][1])]
  if (bars === 1) return two.slice(0, STEPS_PER_BAR)
  return bars === 4 ? [...two, ...two] : two
}

const hitStep = (role: Role, roll: Roll, slices: Slice[], rand?: () => number): Step => ({
  ...emptyStep(),
  ...roleSlice(role, slices, rand),
  roll,
})

/** The preset's first take: each role played by the first slice of its kind. */
export function fillGroove(id: GrooveId, slices: Slice[], bars: PatternBars, brk: BreakShape): Pattern {
  if (id === 'amen') {
    const p = originalOrderPattern(bars, slices.map((s) => s.start), brk.durationSec, brk.bars)
    return { ...p, preset: id }
  }
  const steps = gridFor(id, bars).map((g) => (g ? hitStep(g.role, g.roll, slices) : emptyStep()))
  return { bars, steps, preset: id }
}

const GHOST_DROP = 0.25
const GHOST_MOVE = 0.25
const NEW_GHOSTS = 2
const NEW_GHOST_CHANCE = 1 / 3
const ROLL_CHANCE = 0.5
const SWAP_CHANCE = 0.5

const pickIndex = (n: number, rand: () => number) => Math.min(n - 1, Math.floor(rand() * n))

/**
 * A fresh take on the preset. Kicks, snares and crashes stay where the preset puts them (the
 * bar-start steps stay exactly as in the first take); which slice plays them, the ghost notes,
 * and one possible roll change. Random numbers are drawn in step order so a seed reproduces.
 */
export function dealGroove(id: GrooveId, slices: Slice[], bars: PatternBars, brk: BreakShape, rand: () => number): Pattern {
  const first = fillGroove(id, slices, bars, brk)
  if (id === 'amen') {
    const steps = first.steps.map((st, i) => {
      if (st.slice === null || isProtected(i, st, slices) || rand() >= SWAP_CHANCE) return st
      const kind = slices[st.slice]?.kind
      const same = slices.flatMap((s, k) => (s.kind === kind ? [k] : []))
      return same.length ? { ...st, slice: same[pickIndex(same.length, rand)] } : st
    })
    return { ...first, steps }
  }

  const grid = gridFor(id, bars)
  const steps: Step[] = grid.map(() => emptyStep())
  const roles: (Role | null)[] = grid.map(() => null)
  const place = (i: number, role: Role, roll: Roll) => {
    steps[i] = hitStep(role, roll, slices, rand)
    roles[i] = role
  }

  // the skeleton and hats; the bar-start step is kept exactly
  grid.forEach((g, i) => {
    if (!g || g.role === 'g') return
    if (i % STEPS_PER_BAR === 0) {
      steps[i] = first.steps[i]
      roles[i] = g.role
    } else if (g.role === 'h') {
      steps[i] = first.steps[i]
      roles[i] = 'h'
    } else place(i, g.role, g.roll)
  })

  // ghosts: some drop out, some slide one step onto an empty step
  grid.forEach((g, i) => {
    if (!g || g.role !== 'g') return
    const r = rand()
    if (r < GHOST_DROP) return
    let at = i
    if (r < GHOST_DROP + GHOST_MOVE) {
      const to = i + (rand() < 0.5 ? -1 : 1)
      if (to >= 0 && to < grid.length && grid[to] === null && roles[to] === null) at = to
    }
    if (roles[at] === null) place(at, 'g', g.roll)
  })

  // a breakdown stays bare: no new ghosts, no roll
  if (id === 'sparse') return { bars, steps, preset: id }

  // a couple of new ghosts on empty off-beat 16ths
  const empties = grid.flatMap((g, i) => (g === null && roles[i] === null && i % 2 === 1 ? [i] : []))
  for (let n = 0; n < NEW_GHOSTS && empties.length > 0; n++) {
    if (rand() >= NEW_GHOST_CHANCE) continue
    const [i] = empties.splice(pickIndex(empties.length, rand), 1)
    place(i, 'g', 1)
  }

  // sometimes one ghost or snare rolls
  if (rand() < ROLL_CHANCE) {
    const can = roles.flatMap((r, i) => ((r === 'g' || r === 's') && i % STEPS_PER_BAR !== 0 && (steps[i].roll ?? 1) === 1 ? [i] : []))
    if (can.length) {
      const i = can[pickIndex(can.length, rand)]
      steps[i] = { ...steps[i], roll: rand() < 0.5 ? 2 : 3 }
    }
  }

  return { bars, steps, preset: id }
}
