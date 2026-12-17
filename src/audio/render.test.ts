import { expect, test, vi } from 'vitest'
import { renderWav } from './render'
import { planRange } from './planner'
import { renderRange } from '../model/renderRange'
import { applySongAction } from '../state/songReducer'
import { createSong } from '../model/song'
import { FakeOfflineContext, fakeAudioBuffer } from '../test/fakeAudio'
import { amenSong, arrangedSong } from '../test/songs'

const RATE = 44100
const breakBuffer = (rate = 44100) => fakeAudioBuffer(new Float32Array(Math.round(7.03 * rate)), rate)

function setup() {
  const made: FakeOfflineContext[] = []
  const makeContext = vi.fn((ch: number, len: number, rate: number) => {
    const c = new FakeOfflineContext(ch, len, rate)
    made.push(c)
    return c as unknown as OfflineAudioContext
  })
  return { made, makeContext }
}

test('the file is the music plus a tail until the last hit ends, at most 2 s', async () => {
  const s = amenSong()
  const { made, makeContext } = setup()
  const range = renderRange(s)
  if (range.kind === 'none') throw new Error('expected a range')
  const plan = planRange(s, range)
  const lastEnd = Math.max(...plan.map((h) => h.end))
  const tail = Math.min(2, Math.max(0, lastEnd - range.seconds))
  const r = await renderWav(s, breakBuffer(), { makeContext })
  expect(made[0].numberOfChannels).toBe(2)
  expect(made[0].sampleRate).toBe(RATE)
  expect(made[0].length).toBe(Math.round((range.seconds + tail) * RATE))
  expect(r.seconds).toBeCloseTo(range.seconds + tail, 9)
  expect(r.range).toEqual(range)
})

test('every planned hit is one source: same time, offset, speed and cut', async () => {
  const s = applySongAction(amenSong(), { type: 'setStep', index: 3, patch: { reverse: true, pitch: 5 } })
  const { made, makeContext } = setup()
  const buf = breakBuffer()
  await renderWav(s, buf, { makeContext })
  const plan = planRange(s, renderRange(s))
  const ctx = made[0]
  expect(ctx.sources).toHaveLength(plan.length)
  ctx.sources.forEach((src, i) => {
    const h = plan[i]
    expect(src.starts).toEqual([[h.time, h.hit.offset]])
    expect(src.stops).toEqual([h.end])
    expect(src.playbackRate.value).toBe(h.hit.rate)
    expect(src.buffer === buf).toBe(!h.hit.reverse)
  })
  // fade in over 1 ms, out over the last 4 ms
  const g = ctx.sources[0].gain
  const h = plan[0]
  expect(g[0]).toEqual(['set', 0, h.time])
  expect(g[1]).toEqual(['ramp', h.hit.gain, h.time + 0.001])
  expect(g[g.length - 1]).toEqual(['ramp', 0, h.end])
  expect(g[g.length - 2][2]).toBeCloseTo(h.end - 0.004, 9)
})

test('a 48 kHz break renders with the same timing and pitch as a 44.1 kHz one', async () => {
  const s = amenSong()
  const a = setup()
  const b = setup()
  await renderWav(s, breakBuffer(44100), { makeContext: a.makeContext })
  await renderWav(s, breakBuffer(48000), { makeContext: b.makeContext })
  expect(b.made[0].sampleRate).toBe(RATE)
  expect(b.made[0].sources.map((x) => [x.starts, x.stops, x.playbackRate.value])).toEqual(
    a.made[0].sources.map((x) => [x.starts, x.stops, x.playbackRate.value]),
  )
})

test('a mono break gives a stereo file with both sides alike', async () => {
  const { makeContext } = setup()
  const r = await renderWav(amenSong(), breakBuffer(), { makeContext })
  const v = new DataView(r.wav)
  expect(v.getUint16(22, true)).toBe(2)
  expect(v.getInt16(44, true)).toBe(v.getInt16(46, true))
  expect(v.getInt16(44, true)).toBe(Math.round(10 ** (-1 / 20) * 32767))
})

test('a loop over empty bars gives a silent file of exactly the loop', async () => {
  let s = applySongAction(arrangedSong(), { type: 'setLoop', start: 40, end: 48 })
  s = applySongAction(s, { type: 'toggleLoop' })
  const { made, makeContext } = setup()
  const r = await renderWav(s, breakBuffer(), { makeContext })
  expect(made[0].sources).toHaveLength(0)
  expect(made[0].length).toBe(Math.round(renderRange(s).kind === 'loop' ? (8 * 16 * 60) / 170 / 4 * RATE : 0))
  expect(r.wav.byteLength).toBe(44 + made[0].length * 4)
})

test('no break: refuses', async () => {
  await expect(renderWav(createSong(), breakBuffer(), setup())).rejects.toThrow('nothing to render')
})

test('progress counts 1 to 12, pausing on whole render blocks', async () => {
  const { made, makeContext } = setup()
  const onProgress = vi.fn()
  await renderWav(amenSong(), breakBuffer(), { makeContext, onProgress })
  expect(onProgress.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  for (const t of made[0].suspends) expect(Math.round(t * RATE) % 128).toBe(0)
})

test('aborting stops the progress and rejects', async () => {
  const { makeContext } = setup()
  const ctl = new AbortController()
  const onProgress = vi.fn((n: number) => n === 3 && ctl.abort())
  await expect(renderWav(amenSong(), breakBuffer(), { makeContext, onProgress, signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(onProgress).toHaveBeenCalledTimes(3)
})
