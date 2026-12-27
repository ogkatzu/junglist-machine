import { expect, test, vi } from 'vitest'
import { renderWav } from './render'
import { planRange } from './planner'
import { renderRange } from '../model/renderRange'
import { applySongAction } from '../state/songReducer'
import { createSong } from '../model/song'
import { FakeOfflineContext, NoSuspendOfflineContext, RefusingOfflineContext, fakeAudioBuffer } from '../test/fakeAudio'
import { amenSong, arrangedSong } from '../test/songs'

const RATE = 44100
const breakBuffer = (rate = 44100) => fakeAudioBuffer(new Float32Array(Math.round(7.03 * rate)), rate)

function setup(Ctx: typeof FakeOfflineContext = FakeOfflineContext) {
  const made: FakeOfflineContext[] = []
  const makeContext = vi.fn((ch: number, len: number, rate: number) => {
    const c = new Ctx(ch, len, rate)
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
  const tail = Math.min(2, Math.max(0, lastEnd + 0.004 - range.seconds))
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
    // like Tone live: the 4 ms fade starts at the cut, and the sound stops when it's done
    expect(src.stops).toEqual([h.end + 0.004])
    expect(src.playbackRate.value).toBe(h.hit.rate)
    expect(src.buffer === buf).toBe(!h.hit.reverse)
  })
  // fade in over 1 ms; fade out over 4 ms starting at the cut, as Tone does live
  const g = ctx.sources[0].gain
  const h = plan[0]
  expect(g).toEqual([
    ['set', 0, h.time],
    ['ramp', h.hit.gain, h.time + 0.001],
    ['set', h.hit.gain, h.end],
    ['ramp', 0, h.end + 0.004],
  ])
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
  // the browser floors a pause time to its block, so each must land inside the intended one
  for (const t of made[0].suspends) expect(Math.floor(t * RATE) % 128).toBeLessThan(1)
  expect(new Set(made[0].suspends.map((t) => Math.floor((t * RATE) / 128))).size).toBe(made[0].suspends.length)
})

test('a browser that cannot pause a render (Firefox) still exports, filling the meter at the end', async () => {
  const { makeContext } = setup(NoSuspendOfflineContext)
  const onProgress = vi.fn()
  const r = await renderWav(amenSong(), breakBuffer(), { makeContext, onProgress })
  expect(r.wav.byteLength).toBeGreaterThan(44)
  expect(onProgress.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
})

test('pause points the browser refuses are ignored, not thrown', async () => {
  const { makeContext } = setup(RefusingOfflineContext)
  const onProgress = vi.fn()
  await expect(renderWav(amenSong(), breakBuffer(), { makeContext, onProgress })).resolves.toBeTruthy()
  await new Promise((r) => setTimeout(r, 0))
  expect(onProgress).toHaveBeenLastCalledWith(12)
})

test('a cancelled render settles only once the browser has finished with it', async () => {
  let open!: () => void
  const { made, makeContext } = setup()
  const ctl = new AbortController()
  const settled = vi.fn()
  const p = renderWav(amenSong(), breakBuffer(), {
    makeContext: (c, l, r) => {
      const ctx = makeContext(c, l, r)
      made[0].gate = new Promise((res) => (open = res))
      return ctx
    },
    signal: ctl.signal,
  }).catch((e: Error) => {
    settled(e.name)
  })
  ctl.abort()
  await new Promise((r) => setTimeout(r, 0))
  expect(settled).not.toHaveBeenCalled()
  open()
  await p
  expect(settled).toHaveBeenCalledWith('AbortError')
})

test('aborting stops the progress and rejects', async () => {
  const { makeContext } = setup()
  const ctl = new AbortController()
  const onProgress = vi.fn((n: number) => n === 3 && ctl.abort())
  await expect(renderWav(amenSong(), breakBuffer(), { makeContext, onProgress, signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(onProgress).toHaveBeenCalledTimes(3)
})

const withBass = (s: ReturnType<typeof createSong>) => ({
  ...s,
  bass: { ...s.bass, patterns: { ...s.bass.patterns, A: { bars: 2 as const, notes: [{ start: 0, length: 4, row: 0, slide: false }] } } },
})

test('a bass-only song (no break) renders the bass', async () => {
  const s = withBass(createSong())
  const { made, makeContext } = setup()
  const r = await renderWav(s, null, { makeContext })
  expect(r.range.kind).toBe('pattern')
  expect(r.seconds).toBeGreaterThanOrEqual(2 * 16 * (60 / 170 / 4))
  expect(made[0].sources).toHaveLength(0)
  const sub = made[0].oscillators.find((o) => o.type === 'sine')!
  expect(sub.started).toBe(true)
  expect(sub.frequency.log.some(([fn, v]) => fn === 'set' && Math.abs(v - 55) < 1e-6)).toBe(true)
})

test('a break hit is scaled by the break lane volume', async () => {
  const s = amenSong()
  const { made, makeContext } = setup()
  await renderWav(s, breakBuffer(), { makeContext })
  const plan = planRange(s, renderRange(s))
  expect(plan[0].hit.gain).toBeCloseTo(0.9 * 0.8, 9)
  expect(made[0].sources[0].gain[1]).toEqual(['ramp', expect.closeTo(0.72, 9), expect.any(Number)])
})

test('a muted bass lane builds no bass voice', async () => {
  const s = applySongAction(withBass(amenSong()), { type: 'setLaneMix', lane: 'bass', patch: { mute: true } })
  const { made, makeContext } = setup()
  await renderWav(s, breakBuffer(), { makeContext })
  expect(made[0].oscillators).toHaveLength(0)
})

test('bass and break render together', async () => {
  const s = withBass(amenSong())
  const { made, makeContext } = setup()
  await renderWav(s, breakBuffer(), { makeContext })
  expect(made[0].sources.length).toBeGreaterThan(0)
  expect(made[0].oscillators.length).toBeGreaterThan(0)
})

test('renders a sample bass song with the sample voice', async () => {
  const id = 'c'.repeat(64)
  const base = withBass(createSong())
  const s = { ...base, bass: { ...base.bass, sound: { ...base.bass.sound, id } } }
  const bassSample = { id, buffer: fakeAudioBuffer(new Float32Array(44100)), home: 33, fine: 0 }
  const { made, makeContext } = setup()
  await renderWav(s, null, { makeContext, bassSample })
  expect(made[0].sources).toHaveLength(1)
  expect(made[0].sources[0].buffer).toBe(bassSample.buffer)
  expect(made[0].oscillators).toHaveLength(0)

  // without the sample (not decoded, or gone) the song's bass is the 808 SUB
  const plain = setup()
  await renderWav(s, null, { makeContext: plain.makeContext })
  expect(plain.made[0].sources).toHaveLength(0)
  expect(plain.made[0].oscillators.map((o) => o.type)).toEqual(['sine'])
})
