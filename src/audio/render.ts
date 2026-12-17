import { renderRange, type RenderRange } from '../model/renderRange'
import type { Song } from '../model/song'
import { planRange } from './planner'
import { encodeWav, normalize } from './wav'

export type OfflineFactory = (channels: number, length: number, sampleRate: number) => OfflineAudioContext

const RATE = 44100
/** the last hit may ring on past the music this long, at most */
const MAX_TAIL = 2
/** same fades as live playback */
const FADE_IN = 0.001
const FADE_OUT = 0.004
const METER = 12
/** an offline render can only pause on a whole block of this many samples */
const BLOCK = 128

const abortError = () => new DOMException('The render was cancelled.', 'AbortError')

function reversedCopy(ctx: OfflineAudioContext, buffer: AudioBuffer): AudioBuffer {
  const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
  for (let c = 0; c < buffer.numberOfChannels; c++) out.getChannelData(c).set(Float32Array.from(buffer.getChannelData(c)).reverse())
  return out
}

/** Renders what EXPORT shows (song, loop or pattern) faster than real time to a 44.1 kHz 16-bit stereo WAV. */
export async function renderWav(
  song: Song,
  buffer: AudioBuffer,
  opts: { onProgress?(segments: number): void; signal?: AbortSignal; makeContext?: OfflineFactory } = {},
): Promise<{ wav: ArrayBuffer; range: RenderRange; seconds: number }> {
  const range = renderRange(song)
  if (range.kind === 'none') throw new Error('nothing to render')
  const { signal, onProgress } = opts
  if (signal?.aborted) throw abortError()
  const plan = planRange(song, range)
  const lastEnd = plan.reduce((m, h) => Math.max(m, h.end), 0)
  const seconds = range.seconds + Math.min(MAX_TAIL, Math.max(0, lastEnd - range.seconds))
  const length = Math.max(1, Math.round(seconds * RATE))
  const ctx = (opts.makeContext ?? ((c, l, r) => new OfflineAudioContext(c, l, r)))(2, length, RATE)

  const backward = plan.some((h) => h.hit.reverse) ? reversedCopy(ctx, buffer) : null
  for (const { time, end, hit } of plan) {
    const src = ctx.createBufferSource()
    src.buffer = hit.reverse ? backward : buffer
    src.playbackRate.value = hit.rate
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, time)
    g.gain.linearRampToValueAtTime(hit.gain, time + FADE_IN)
    g.gain.setValueAtTime(hit.gain, Math.max(time + FADE_IN, end - FADE_OUT))
    g.gain.linearRampToValueAtTime(0, end)
    src.connect(g).connect(ctx.destination)
    src.start(time, hit.offset)
    src.stop(end)
  }

  // pause the render at even points to move the meter; points too close together share one pause
  let shown = 0
  const show = (upTo: number) => {
    while (shown < upTo && !signal?.aborted) {
      shown++
      onProgress?.(shown)
    }
  }
  const points = new Map<number, number>()
  for (let k = 1; k < METER; k++) {
    const frame = Math.floor((k / METER) * length / BLOCK) * BLOCK
    if (frame > 0 && frame < length) points.set(frame, k)
  }
  for (const [frame, k] of points) {
    void ctx.suspend(frame / RATE).then(() => {
      show(k)
      return ctx.resume()
    })
  }

  let onAbort = () => {}
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortError())
    signal?.addEventListener('abort', onAbort, { once: true })
  })
  try {
    const out = await Promise.race([ctx.startRendering(), aborted])
    show(METER)
    const channels = [out.getChannelData(0), out.getChannelData(out.numberOfChannels > 1 ? 1 : 0)]
    normalize(channels)
    return { wav: encodeWav(channels, RATE), range, seconds }
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}
