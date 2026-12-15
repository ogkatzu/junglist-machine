import type { Slice } from './breakInfo'
import { STEPS_PER_BAR, type Pattern, type Step } from './pattern'

/** Small seeded random generator, so a Vary can be reproduced from its seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MOVE_CHANCE = 0.3
const ROLL_CHANCE = 0.4
const PITCHES = [-5, -2, 2, 5]

const pick = <T,>(xs: T[], rand: () => number): T => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))]

/** Bar downbeats and kicks on the beat: the steps that keep a groove's footing. */
export function isProtected(i: number, step: Step, slices: Slice[]): boolean {
  if (i % STEPS_PER_BAR === 0) return true
  return i % 4 === 0 && step.slice !== null && slices[step.slice]?.kind === 'k'
}

function mostUsedSnare(p: Pattern, slices: Slice[]): number | null {
  const counts = new Map<number, number>()
  for (const st of p.steps) {
    if (st.slice !== null && slices[st.slice]?.kind === 's') counts.set(st.slice, (counts.get(st.slice) ?? 0) + 1)
  }
  let best: number | null = null
  let n = 0
  for (const [k, c] of counts) if (c > n) [best, n] = [k, c]
  return best
}

/**
 * A jungle-style re-edit of the pattern: swapped hits, stutters, reversed and
 * re-pitched hits, and sometimes a ghost-snare roll at the end. Bar downbeats
 * and kicks on the beat are left alone so the groove keeps its footing.
 */
export function vary(p: Pattern, slices: Slice[], rand: () => number): Pattern {
  const steps = p.steps.map((s) => ({ ...s }))
  const eligible = (i: number) => steps[i].slice !== null && !isProtected(i, p.steps[i], slices)

  for (let i = 0; i < steps.length; i++) {
    if (!eligible(i) || rand() >= MOVE_CHANCE) continue
    const st = steps[i]
    const move = Math.floor(rand() * 4)
    if (move === 0) {
      const kind = slices[st.slice!]?.kind
      const same = slices.flatMap((s, k) => (s.kind === kind ? [k] : []))
      if (same.length) st.slice = pick(same, rand)
    } else if (move === 1) {
      for (let j = i - 1; j >= 0; j--) {
        if (steps[j].slice !== null) {
          st.slice = steps[j].slice
          break
        }
      }
    } else if (move === 2) {
      st.reverse = !st.reverse
    } else {
      st.pitch = pick(PITCHES, rand)
    }
  }

  const snare = mostUsedSnare(p, slices)
  if (snare !== null && rand() < ROLL_CHANCE) {
    const from = steps.length - 4
    for (let k = 0; k < 4; k++) {
      const i = from + k
      if (isProtected(i, p.steps[i], slices)) continue
      steps[i] = { ...steps[i], slice: snare, volume: 0.5, pitch: k, reverse: false, muted: false }
    }
  }

  const changed = steps.some((s, i) => JSON.stringify(s) !== JSON.stringify(p.steps[i]))
  if (!changed) {
    const first = steps.findIndex((_, i) => eligible(i))
    if (first === -1) return p
    steps[first].reverse = !steps[first].reverse
  }
  return { ...p, steps }
}
