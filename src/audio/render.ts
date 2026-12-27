import { renderRange, type RenderRange } from '../model/renderRange'
import type { Song } from '../model/song'
import { laneGain, planBass, planRange } from './planner'
import { createBassVoice, type BassSample } from './bassVoice'
import { SUB_808, voiceSound } from '../model/bass'
import { encodeWav, normalize } from './wav'

export type OfflineFactory = (channels: number, length: number, sampleRate: number) => OfflineAudioContext

const RATE = 44100
/** a bass note's release, at most */
const BASS_RELEASE = 0.03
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

/**
 * Renders what EXPORT shows (song, loop or pattern) faster than real time to a 44.1 kHz 16-bit stereo WAV:
 * the break (when one is loaded) and the bass, each at its lane's level. The bass plays `bassSample`
 * when it is the song's sound, as it does live; without it, 808 SUB.
 */
export async function renderWav(
  song: Song,
  buffer: AudioBuffer | null,
  opts: {
    onProgress?(segments: number): void
    signal?: AbortSignal
    makeContext?: OfflineFactory
    bassSample?: BassSample | null
  } = {},
): Promise<{ wav: ArrayBuffer; range: RenderRange; seconds: number }> {
  const range = renderRange(song)
  if (range.kind === 'none') throw new Error('nothing to render')
  const { signal, onProgress } = opts
  if (signal?.aborted) throw abortError()
  const plan = buffer ? planRange(song, range) : []
  const bassPlan = planBass(song, range)
  // each sound runs FADE_OUT past its cut, as it does live; a bass note its release
  const lastEnd = Math.max(
    plan.reduce((m, h) => Math.max(m, h.end + FADE_OUT), 0),
    bassPlan.reduce((m, e) => Math.max(m, e.end + BASS_RELEASE), 0),
  )
  const seconds = range.seconds + Math.min(MAX_TAIL, Math.max(0, lastEnd - range.seconds))
  const length = Math.max(1, Math.round(seconds * RATE))
  const ctx = (opts.makeContext ?? ((c, l, r) => new OfflineAudioContext(c, l, r)))(2, length, RATE)

  const backward = buffer && plan.some((h) => h.hit.reverse) ? reversedCopy(ctx, buffer) : null
  for (const { time, end, hit } of plan) {
    const src = ctx.createBufferSource()
    src.buffer = hit.reverse ? backward : buffer
    src.playbackRate.value = hit.rate
    const g = ctx.createGain()
    // like Tone live: fade in from the start, and fade out from the cut, stopping once the fade is done
    const cut = Math.max(end, time + FADE_IN)
    g.gain.setValueAtTime(0, time)
    g.gain.linearRampToValueAtTime(hit.gain, time + FADE_IN)
    g.gain.setValueAtTime(hit.gain, cut)
    g.gain.linearRampToValueAtTime(0, cut + FADE_OUT)
    src.connect(g).connect(ctx.destination)
    src.start(time, hit.offset)
    src.stop(cut + FADE_OUT)
  }

  if (bassPlan.length) {
    const sample = opts.bassSample ?? null
    const sound = voiceSound(song.bass.sound, sample !== null && sample.id === song.bass.sound.id)
    const voice = createBassVoice(ctx, ctx.destination, sound, laneGain(song, 'bass'), sound.id === SUB_808 ? null : sample)
    for (const e of bassPlan) voice.play(e, 0)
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
  // some browsers (Firefox) can't pause an offline render: their meter fills at the end
  if (typeof ctx.suspend === 'function') {
    for (const [frame, k] of points) {
      // half a sample in, so the browser's rounding down lands on the intended block
      ctx
        .suspend((frame + 0.5) / RATE)
        .then(() => {
          show(k)
          return ctx.resume()
        })
        .catch(() => {}) // a refused pause point only costs a meter step
    }
  }

  // an offline render can't be stopped: a cancelled one still runs to its end, and only then gives up
  const out = await ctx.startRendering()
  if (signal?.aborted) throw abortError()
  show(METER)
  const channels = [out.getChannelData(0), out.getChannelData(out.numberOfChannels > 1 ? 1 : 0)]
  normalize(channels)
  return { wav: encodeWav(channels, RATE), range, seconds }
}
