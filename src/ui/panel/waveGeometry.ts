import type { Slice } from '../../model/breakInfo'

type Span = Pick<Slice, 'start' | 'end'>

export function timeToX(t: number, duration: number, width: number): number {
  return (t / duration) * width
}

export function xToTime(x: number, duration: number, width: number): number {
  return (x / width) * duration
}

/** Index of the slice that contains time t, or -1. */
export function sliceAt(t: number, slices: Span[]): number {
  return slices.findIndex((s, i) => t >= s.start && (t < s.end || (i === slices.length - 1 && t === s.end)))
}

/** The boundary (1..n-1) within tolPx of x, or -1. */
export function markerNear(x: number, slices: Span[], duration: number, width: number, tolPx = 6): number {
  let best = -1
  let bestD = Infinity
  for (let i = 1; i < slices.length; i++) {
    const d = Math.abs(timeToX(slices[i].start, duration, width) - x)
    if (d <= tolPx && d < bestD) {
      best = i
      bestD = d
    }
  }
  return best
}
