import type { SliceKind } from '../../model/breakInfo'
import { STEPS_PER_BAR } from '../../model/pattern'

export const KIND_WORD: Record<SliceKind, string> = { k: 'KICK', s: 'SNARE', h: 'HAT', g: 'GHOST', c: 'CRASH' }

/** "STEP 1.3": bar and 16th within the bar, counted from 1. */
export function stepName(index: number): string {
  return `STEP ${Math.floor(index / STEPS_PER_BAR) + 1}.${(index % STEPS_PER_BAR) + 1}`
}

export const two = (n: number) => String(n).padStart(2, '0')
