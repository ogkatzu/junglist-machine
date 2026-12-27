import { beforeEach, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const calls: string[] = []
  const transport = {
    bpm: { value: 120 },
    position: 0 as number | string,
    start: vi.fn(() => calls.push('transport.start')),
    stop: vi.fn(() => calls.push('transport.stop')),
    active: new Set<number>(),
    nextId: 0,
    scheduleRepeat: vi.fn((): number => {
      const id = transport.nextId++
      transport.active.add(id)
      return id
    }),
    clear: vi.fn((id: number) => { transport.active.delete(id) }),
  }
  const synth = { triggerAttackRelease: vi.fn(), toDestination: vi.fn(), dispose: vi.fn() }
  synth.toDestination.mockReturnValue(synth)
  const start = vi.fn(() => {
    calls.push('Tone.start')
    return Promise.resolve()
  })
  type Src = {
    opts: Record<string, unknown>
    buffer: unknown
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
    dispose: ReturnType<typeof vi.fn>
    playbackRate: { value: number }
  }
  const sources: Src[] = []
  const ToneBufferSource = vi.fn(function (this: Src, opts: Record<string, unknown>) {
    this.opts = opts
    this.buffer = opts.url
    this.playbackRate = { value: (opts.playbackRate as number) ?? 1 }
    this.start = vi.fn(() => this)
    this.stop = vi.fn(() => this)
    this.dispose = vi.fn()
    ;(this as unknown as { toDestination: () => Src }).toDestination = () => this
    sources.push(this)
  })
  const ToneAudioBuffer = Object.assign(
    vi.fn(function (this: { src: unknown; reversed: boolean }, src: unknown) { this.src = src; this.reversed = false }),
    { fromArray: vi.fn((arr: unknown) => ({ src: arr, reversed: true })) },
  )
  const draw = { schedule: vi.fn((cb: () => void) => cb()), cancel: vi.fn() }
  const ctx = { raw: null as unknown, decodeAudioData: vi.fn() }
  const destination = {}
  const connect = vi.fn()
  return { calls, transport, synth, start, sources, ToneBufferSource, ToneAudioBuffer, draw, ctx, destination, connect }
})

vi.mock('tone', () => ({
  start: fake.start,
  getTransport: () => fake.transport,
  Synth: vi.fn(function () { return fake.synth }),
  ToneBufferSource: fake.ToneBufferSource,
  ToneAudioBuffer: fake.ToneAudioBuffer,
  getDraw: () => fake.draw,
  now: () => 10,
  getContext: () => ({ rawContext: fake.ctx.raw, decodeAudioData: fake.ctx.decodeAudioData }),
  getDestination: () => fake.destination,
  connect: fake.connect,
}))

import { createToneEngine } from './engine'
import { applySongAction } from '../state/songReducer'
import { emptyStep, setPatternBars } from '../model/pattern'
import { stepDuration } from './hits'
import { amenSong, arrangedSong } from '../test/songs'
import { planRange } from './planner'
import { renderRange } from '../model/renderRange'
import { createSong, type Song } from '../model/song'
import { FakeOfflineContext, fakeAudioBuffer } from '../test/fakeAudio'

function scheduledClick(): (time: number) => void {
  const calls = fake.transport.scheduleRepeat.mock.calls as unknown as [(t: number) => void][]
  return calls[calls.length - 1][0]
}

beforeEach(() => {
  fake.calls.length = 0
  fake.transport.bpm.value = 120
  fake.transport.start.mockClear()
  fake.transport.stop.mockClear()
  fake.transport.scheduleRepeat.mockClear()
  fake.transport.active.clear()
  fake.synth.triggerAttackRelease.mockClear()
  fake.synth.dispose.mockClear()
  fake.start.mockClear()
  fake.sources.length = 0
  fake.draw.cancel.mockClear()
  fake.ctx.raw = new FakeOfflineContext(2, 1, 44100)
  fake.connect.mockClear()
})

const raw = () => fake.ctx.raw as FakeOfflineContext

const fakeBuffer = () =>
  ({ duration: 7.03, sampleRate: 44100, numberOfChannels: 1, length: 4, getChannelData: () => new Float32Array([1, 2, 3, 4]) }) as unknown as AudioBuffer

async function playingSequencer() {
  const engine = createToneEngine()
  engine.setBreak(fakeBuffer())
  engine.setSong(amenSong())
  await engine.play()
  return engine
}

describe('break sequencer', () => {
  test('each step plays its slice; a new hit cuts the previous one at its own time', async () => {
    await playingSequencer()
    const tick = scheduledClick()
    tick(1)
    tick(1.1)
    tick(1.2)
    expect(fake.sources).toHaveLength(3)
    const secondStart = fake.sources[1].start.mock.calls[0][0] as number
    expect(fake.sources[0].stop).toHaveBeenCalledWith(secondStart)
  })

  test('the hit starts at the slice, plays for its length at the tempo-fit rate, at its volume', async () => {
    await playingSequencer()
    scheduledClick()(2)
    const [t, offset, dur, gain] = fake.sources[0].start.mock.calls[0] as number[]
    const rate = 170 / 136.6
    expect(t).toBe(2)
    expect(offset).toBe(0)
    expect(dur).toBeCloseTo(7.03 / 16 / rate)
    // the step's volume times the BREAK lane's default 0.8
    expect(gain).toBeCloseTo(0.9 * 0.8)
    expect(fake.sources[0].playbackRate.value).toBeCloseTo(rate)
  })

  test('a backwards step plays from the reversed copy of the break', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { reverse: true } }))
    scheduledClick()(1)
    expect((fake.sources[0].buffer as { reversed: boolean }).reversed).toBe(true)
  })

  test('shrinking the pattern while playing wraps the step count', async () => {
    const engine = await playingSequencer()
    const seen: Array<number | null> = []
    engine.onStep((i) => seen.push(i))
    const tick = scheduledClick()
    for (let i = 0; i < 20; i++) tick(i)
    const s = amenSong()
    engine.setSong({ ...s, patterns: { ...s.patterns, A: setPatternBars(s.patterns.A, 1) } })
    tick(21)
    expect(seen[seen.length - 1]).toBe(4)
  })

  test('changing pattern, bars or tempo while playing never adds a schedule', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setPattern', id: 'B' }))
    engine.setSong(applySongAction(amenSong(), { type: 'setBars', bars: 4 }))
    engine.setTempo(180)
    expect(fake.transport.active.size).toBe(1)
  })

  test('loading a break while the click plays swaps to one sequencer schedule', async () => {
    const engine = createToneEngine()
    await engine.play()
    engine.setSong(amenSong())
    engine.setBreak(fakeBuffer())
    expect(fake.transport.active.size).toBe(1)
    scheduledClick()(1)
    expect(fake.sources).toHaveLength(1)
  })

  test('ejecting while playing goes silent without errors', async () => {
    const engine = await playingSequencer()
    engine.setBreak(null)
    expect(() => scheduledClick()(1)).not.toThrow()
    expect(fake.sources).toHaveLength(0)
  })

  test('stop cuts every scheduled hit, not only the last', async () => {
    const engine = await playingSequencer()
    const tick = scheduledClick()
    tick(11)
    tick(11.1)
    engine.stop()
    for (const src of fake.sources) expect(src.stop.mock.calls.at(-1)?.[0]).toBe(10)
  })

  test('stop does not throw when a source cannot be stopped', async () => {
    const engine = await playingSequencer()
    scheduledClick()(11)
    fake.sources[0].stop.mockImplementation(() => {
      throw new Error('not started')
    })
    expect(() => engine.stop()).not.toThrow()
  })

  test('ejecting while playing turns the step light off and falls back to the click', async () => {
    const engine = await playingSequencer()
    const seen: (number | null)[] = []
    engine.onStep((i) => seen.push(i))
    engine.setBreak(null)
    expect(seen).toEqual([null])
    expect(fake.transport.active.size).toBe(1)
    expect((fake.transport.scheduleRepeat.mock.calls as unknown as unknown[][]).at(-1)?.[1]).toBe('4n')
  })

  test('a break loaded while the click plays starts the groove from bar 1', async () => {
    const engine = createToneEngine()
    await engine.play()
    engine.setSong(amenSong())
    fake.calls.length = 0
    fake.transport.position = '0:2:1'
    engine.setBreak(fakeBuffer())
    expect(fake.calls).toEqual(['transport.stop', 'transport.start'])
    expect(fake.transport.position).toBe(0)
  })

  test('play, stop, play during unlock starts the transport once', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(amenSong())
    const first = engine.play()
    engine.stop()
    const second = engine.play()
    await Promise.all([first, second])
    expect(fake.transport.start).toHaveBeenCalledTimes(1)
  })

  test('ejecting while playing restarts the click from beat 1', async () => {
    const engine = await playingSequencer()
    fake.calls.length = 0
    fake.transport.position = '0:2:0'
    engine.setBreak(null)
    expect(fake.calls).toEqual(['transport.stop', 'transport.start'])
    expect(fake.transport.position).toBe(0)
    scheduledClick()(1)
    expect(fake.synth.triggerAttackRelease.mock.calls[0][0]).toBe('C6')
  })

  test('loading a break while the click plays drops the click', async () => {
    const engine = createToneEngine()
    await engine.play()
    engine.setSong(amenSong())
    engine.setBreak(fakeBuffer())
    expect(fake.synth.dispose).toHaveBeenCalled()
  })

  test('muted steps make no sound', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { muted: true } }))
    scheduledClick()(1)
    expect(fake.sources).toHaveLength(0)
  })

  test('a hit whose LENGTH has already ended is not stretched by the next hit', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { length: 0.1 } }))
    const tick = scheduledClick()
    tick(1)
    tick(1.5)
    expect(fake.sources[0].stop).not.toHaveBeenCalled()
  })

  test('quick Play, Stop, Play while audio unlocks leaves exactly one schedule', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(amenSong())
    const first = engine.play()
    engine.stop()
    const second = engine.play()
    await Promise.all([first, second])
    expect(fake.transport.active.size).toBe(1)
  })

  test('after audio is refused once, the next Play still plays', async () => {
    const engine = createToneEngine()
    fake.start.mockImplementationOnce(() => Promise.reject(new Error('not allowed')))
    await expect(engine.play()).rejects.toThrow()
    expect(engine.isPlaying()).toBe(false)
    await engine.play()
    expect(fake.transport.start).toHaveBeenCalledTimes(1)
  })

  test('stop tells listeners there is no current step', async () => {
    const engine = await playingSequencer()
    const seen: Array<number | null> = []
    engine.onStep((i) => seen.push(i))
    engine.stop()
    expect(seen).toEqual([null])
  })

  test('a ×3 roll plays three sources across one step', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { roll: 3 } }))
    scheduledClick()(1)
    expect(fake.sources).toHaveLength(3)
    const step = stepDuration(170)
    const starts = fake.sources.map((x) => x.start.mock.calls[0] as number[])
    expect(starts.map((c) => c[0])).toEqual([1, expect.closeTo(1 + step / 3), expect.closeTo(1 + (2 * step) / 3)])
    expect(starts[1][3]).toBeCloseTo(starts[0][3] * 0.85)
    expect(starts[2][3]).toBeCloseTo(starts[0][3] * 0.85 ** 2)
  })

  test('a roll is choked by the next step', async () => {
    const engine = await playingSequencer()
    engine.setSong(applySongAction(amenSong(), { type: 'setStep', index: 0, patch: { roll: 2 } }))
    const tick = scheduledClick()
    const step = stepDuration(170)
    tick(1)
    tick(1 + step)
    expect(fake.sources).toHaveLength(3)
    // the second roll hit ends inside its own step, so the next step needs no stop on it
    expect(fake.sources[1].stop).not.toHaveBeenCalled()
    const [t, , dur] = fake.sources[1].start.mock.calls[0] as number[]
    expect(t + dur).toBeLessThanOrEqual(1 + step + 1e-9)
  })

  test('a roll on a swung off-beat step finishes before the next step', async () => {
    const engine = await playingSequencer()
    let s = applySongAction(amenSong(), { type: 'setSwing', swing: 0.3 })
    s = applySongAction(s, { type: 'setStep', index: 1, patch: { roll: 4 } })
    engine.setSong(s)
    const tick = scheduledClick()
    const step = stepDuration(170)
    tick(1)
    fake.sources.length = 0
    tick(1 + step)
    expect(fake.sources).toHaveLength(4)
    const last = fake.sources[3].start.mock.calls[0] as number[]
    expect(last[0] + last[2]).toBeLessThanOrEqual(1 + 2 * step + 1e-9)
  })

  test('audition plays the roll', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(amenSong())
    await engine.audition({ ...emptyStep(), slice: 3, roll: 4 }, { start: 1, end: 1.5, kind: 's' })
    expect(fake.sources).toHaveLength(4)
  })

  test('audition plays one hit right now', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(amenSong())
    await engine.audition({ ...emptyStep(), slice: 3 }, { start: 1, end: 1.5, kind: 's' })
    expect(fake.sources).toHaveLength(1)
    expect(fake.sources[0].start.mock.calls[0][0]).toBe(10)
    expect(fake.sources[0].start.mock.calls[0][1]).toBe(1)
  })
})

test('a new engine is set to 170 BPM', () => {
  createToneEngine()
  expect(fake.transport.bpm.value).toBe(170)
})

test('play unlocks audio before starting the transport', async () => {
  const engine = createToneEngine()
  await engine.play()
  expect(fake.calls).toEqual(['Tone.start', 'transport.start'])
  expect(engine.isPlaying()).toBe(true)
})

test('an engine that is never played schedules nothing', () => {
  createToneEngine()
  expect(fake.transport.scheduleRepeat).not.toHaveBeenCalled()
})

test('stop clears the click schedule', async () => {
  const engine = createToneEngine()
  await engine.play()
  engine.stop()
  expect(fake.transport.active.size).toBe(0)
})

test('rapid play/stop/play/play leaves exactly one click schedule and ignores the extra play', async () => {
  const engine = createToneEngine()
  await engine.play()
  engine.stop()
  await engine.play()
  await engine.play()
  expect(fake.transport.active.size).toBe(1)
  expect(fake.transport.start).toHaveBeenCalledTimes(2)
})

test('two plays fired together start the transport once', async () => {
  const engine = createToneEngine()
  await Promise.all([engine.play(), engine.play()])
  expect(fake.transport.start).toHaveBeenCalledTimes(1)
})

test('stop pressed while audio is still unlocking keeps it stopped', async () => {
  const engine = createToneEngine()
  const p = engine.play()
  engine.stop()
  await p
  expect(fake.transport.start).not.toHaveBeenCalled()
  expect(engine.isPlaying()).toBe(false)
})

test('after stop then play, the first click is the accented one', async () => {
  const engine = createToneEngine()
  await engine.play()
  const first = scheduledClick()
  first(0); first(0.35)
  engine.stop()
  expect(fake.transport.position).toBe(0)
  await engine.play()
  fake.synth.triggerAttackRelease.mockClear()
  fake.synth.dispose.mockClear()
  const click = scheduledClick()
  click(1)
  expect(fake.synth.triggerAttackRelease.mock.calls[0][0]).toBe('C6')
  click(1.35)
  expect(fake.synth.triggerAttackRelease.mock.calls[1][0]).toBe('C5')
})

test('clicks are scheduled at the audio-clock time they are given', async () => {
  const engine = createToneEngine()
  await engine.play()
  scheduledClick()(2.5)
  expect(fake.synth.triggerAttackRelease.mock.calls[0][2]).toBe(2.5)
})

test('tempo changes apply live without stopping', async () => {
  const engine = createToneEngine()
  await engine.play()
  engine.setTempo(175)
  expect(fake.transport.bpm.value).toBe(175)
  expect(fake.transport.stop).not.toHaveBeenCalled()
})

test('a NaN tempo never reaches the transport', () => {
  const engine = createToneEngine()
  engine.setTempo(NaN)
  expect(fake.transport.bpm.value).toBe(170)
})

describe('song mode', () => {
  const SLICE = 7.03 / 16
  const arranged = arrangedSong
  async function playingSong(song = arranged()) {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(song)
    engine.setMode('song')
    const steps: (number | null)[] = []
    engine.onStep((i) => steps.push(i))
    const ended = vi.fn()
    engine.onEnd(ended)
    await engine.play()
    const tick = scheduledClick()
    return { engine, tick, steps, ended }
  }
  const offsets = () => fake.sources.map((x) => x.start.mock.calls[0][1] as number)

  test('one pass of the song sounds exactly like the export plan: same starts, same cuts', async () => {
    let song = applySongAction(arranged(), { type: 'setStep', index: 1, patch: { roll: 3 } })
    song = applySongAction(song, { type: 'setStep', index: 4, patch: { length: 0.2 } })
    song = { ...song, swing: 0.2 }
    const { tick } = await playingSong(song)
    const stepSec = stepDuration(song.tempo)
    for (let n = 0; n < 48; n++) tick(n * stepSec)
    const plan = planRange(song, renderRange(song))
    expect(fake.sources).toHaveLength(plan.length)
    fake.sources.forEach((src, i) => {
      const [time, offset, dur] = src.start.mock.calls[0] as number[]
      expect(time).toBeCloseTo(plan[i].time, 6)
      expect(offset).toBeCloseTo(plan[i].hit.offset, 6)
      const end = src.stop.mock.calls.length ? (src.stop.mock.calls[0][0] as number) : time + dur
      expect(end).toBeCloseTo(plan[i].end, 6)
    })
  })

  test('plays each bar from its own pattern; an empty bar is silent but still lights', async () => {
    const { tick, steps } = await playingSong()
    for (let n = 0; n < 48; n++) tick(n)
    expect(offsets()[0]).toBeCloseTo(0)
    // bar 2 is empty: hits only from bar 1 (16 steps) then bar 3's first step
    expect(fake.sources).toHaveLength(17)
    expect(offsets()[16]).toBeCloseTo(5 * SLICE)
    expect(steps.slice(0, 48)).toEqual(Array.from({ length: 48 }, (_, i) => i))
  })

  test('a slot past a shortened pattern plays its bar wrapped', async () => {
    let s = amenSong() // A is 2 bars: bar 1 starts on slice 0, bar 2 on slice 0 too (i % 16)
    s = applySongAction(s, { type: 'setStep', index: 16, patch: { slice: 9 } })
    s = applySongAction(s, { type: 'paintBars', from: 0, to: 0 }) // A0 A1
    s = applySongAction(s, { type: 'setBars', bars: 1 }) // A1 is now beyond the pattern
    const { tick } = await playingSong(s)
    tick(16) // bar 2 = A bar 1 % 1 = bar 0, step 0 → slice 0
    expect(offsets()[0]).toBeCloseTo(0)
  })

  test('with the loop on, it starts at the loop and wraps', async () => {
    let s = arranged()
    s = applySongAction(s, { type: 'setLoop', start: 2, end: 3 })
    s = applySongAction(s, { type: 'toggleLoop' })
    const { tick, steps } = await playingSong(s)
    tick(0)
    tick(1)
    for (let n = 2; n < 16; n++) tick(n)
    tick(16)
    expect(steps[0]).toBe(32)
    expect(steps[16]).toBe(32)
    expect(offsets()[0]).toBeCloseTo(5 * SLICE)
  })

  test('at the end it reports once, plays nothing more and turns the light off', async () => {
    const { tick, steps, ended } = await playingSong()
    for (let n = 0; n < 48; n++) tick(n)
    const before = fake.sources.length
    tick(48)
    tick(49)
    expect(ended).toHaveBeenCalledTimes(1)
    expect(fake.sources).toHaveLength(before)
    expect(steps[steps.length - 1]).toBeNull()
  })

  test('an undo that empties the arrangement ends at the next bar', async () => {
    const { engine, tick, ended } = await playingSong()
    tick(0)
    engine.setSong(amenSong())
    for (let n = 1; n < 16; n++) tick(n)
    expect(ended).not.toHaveBeenCalled()
    expect(fake.sources).toHaveLength(1)
    tick(16)
    expect(ended).toHaveBeenCalledTimes(1)
  })

  test('turning the loop off while playing carries on from the playhead', async () => {
    let s = arranged()
    s = applySongAction(s, { type: 'paintBars', from: 3, to: 9 }) // A painted through bar 10
    s = applySongAction(s, { type: 'setLoop', start: 0, end: 2 })
    s = applySongAction(s, { type: 'toggleLoop' })
    const { engine, tick, steps } = await playingSong(s)
    for (let n = 0; n < 16 * 9; n++) tick(n) // nine bars of the loop 0,1,0,1…: the playhead is in bar 0
    engine.setSong(applySongAction(s, { type: 'toggleLoop' }))
    tick(16 * 9)
    expect(steps[steps.length - 1]).toBe(16) // carries on into bar 1, not to bar 9 or the end
  })

  test('turning the loop on while playing goes to the loop start at the next bar', async () => {
    let s = arranged()
    s = applySongAction(s, { type: 'paintBars', from: 3, to: 9 })
    s = applySongAction(s, { type: 'setLoop', start: 6, end: 8 })
    const { engine, tick, steps } = await playingSong(s)
    for (let n = 0; n < 16 * 3 + 4; n++) tick(n) // in bar 3
    engine.setSong(applySongAction(s, { type: 'toggleLoop' }))
    for (let n = 16 * 3 + 4; n < 16 * 4; n++) tick(n)
    expect(steps[steps.length - 1]).toBe(16 * 3 + 15)
    tick(16 * 4)
    expect(steps[steps.length - 1]).toBe(16 * 6)
  })

  test('pattern mode is the default and ignores the arrangement', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(arranged())
    const steps: (number | null)[] = []
    engine.onStep((i) => steps.push(i))
    await engine.play()
    const tick = scheduledClick()
    tick(0)
    tick(1)
    expect(steps).toEqual([0, 1])
  })
})

describe('bass', () => {
  const bassSong = (base: Song = createSong()): Song => ({
    ...base,
    swing: 0,
    bass: {
      ...base.bass,
      patterns: { ...base.bass.patterns, A: { bars: 1, notes: [{ start: 0, length: 4, row: 0, slide: false }, { start: 4, length: 4, row: 4, slide: true }] } },
    },
  })
  const sub = () => raw().oscillators.find((o) => o.type === 'sine')!
  /** pitches the sub was set to for a new note (not the hold before a slide, which follows a cancel at the same time) */
  const subSets = () => {
    const log = sub().frequency.log
    return log
      .filter(([fn, , t], i) => fn === 'set' && !(log[i - 1]?.[0] === 'cancel' && log[i - 1][2] === t))
      .map(([, v]) => Math.round(v * 100) / 100)
  }

  test('no break but bass notes: START runs the 16th tick, not the click', async () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    await engine.play()
    expect((fake.transport.scheduleRepeat.mock.calls as unknown as unknown[][]).at(-1)?.[1]).toBe('16n')
  })

  test('no break and no bass: still the click', async () => {
    const engine = createToneEngine()
    engine.setSong(createSong())
    await engine.play()
    expect((fake.transport.scheduleRepeat.mock.calls as unknown as unknown[][]).at(-1)?.[1]).toBe('4n')
  })

  test('nothing is built before the first play or audition', () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    expect(raw().oscillators).toHaveLength(0)
    expect(fake.connect).not.toHaveBeenCalled()
  })

  test('the tick plays bass notes on their step through one voice', async () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    await engine.play()
    const tick = scheduledClick()
    const step = stepDuration(170)
    for (let n = 0; n < 8; n++) tick(1 + n * step)
    expect(subSets()).toContain(55)
    // the slide note bends rather than sets
    expect(sub().frequency.log.some(([fn, v]) => fn === 'exp' && Math.abs(v - 82.41) < 0.01)).toBe(true)
    expect(raw().oscillators.map((o) => o.type)).toEqual(['sine'])
    expect(fake.connect).toHaveBeenCalledTimes(1)
  })

  test('the bass loops its own pattern length, apart from the break', async () => {
    const engine = createToneEngine()
    engine.setBreak(fakeBuffer())
    engine.setSong(bassSong(amenSong()))
    await engine.play()
    const tick = scheduledClick()
    const step = stepDuration(170)
    for (let n = 0; n < 17; n++) tick(1 + n * step)
    expect(subSets().filter((v) => v === 55)).toHaveLength(2)
  })

  test('a muted bass lane is silent from the next 16th, on the same voice', async () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    await engine.play()
    const tick = scheduledClick()
    tick(1)
    const before = raw().oscillators.length
    engine.setSong(applySongAction(bassSong(), { type: 'setLaneMix', lane: 'bass', patch: { mute: true } }))
    tick(1.1)
    expect(raw().oscillators.length).toBe(before)
    // the lane level glides to 0 at that 16th
    expect(raw().gains.some((g) => g.log.some(([fn, v, t]) => fn === 'target' && v === 0 && t === 1.1))).toBe(true)
    // no new notes while muted
    const attacks = () => raw().gains.flatMap((g) => g.log).filter(([fn, v]) => fn === 'ramp' && v === 1).length
    const n = attacks()
    for (let k = 2; k < 17; k++) tick(1 + k * 0.1)
    expect(attacks()).toBe(n)
  })

  test('a new sound changes the running voice: no rebuild, a held note keeps sounding', async () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    await engine.play()
    const tick = scheduledClick()
    tick(1)
    const built = raw().oscillators.length
    engine.setSong(applySongAction(bassSong(), { type: 'setBassSound', patch: { grit: 0.9 } }))
    tick(1.1)
    expect(raw().oscillators.length).toBe(built)
    expect(raw().oscillators.every((o) => o.stopAt === undefined)).toBe(true)
  })

  test('stop fades the bass and stops its oscillators on the audio clock, after the fade', async () => {
    const engine = createToneEngine()
    engine.setSong(bassSong())
    await engine.play()
    scheduledClick()(11)
    engine.stop()
    expect(raw().oscillators.length).toBeGreaterThan(0)
    expect(raw().oscillators.every((o) => o.stopAt !== undefined && o.stopAt >= 10 + 0.01)).toBe(true)
  })

  test('song mode reads the bass row; the song ends after the last bar on either row', async () => {
    const engine = createToneEngine()
    const s = applySongAction(bassSong(), { type: 'paintBassBars', from: 0, to: 0 })
    engine.setSong(s)
    engine.setMode('song')
    const ended = vi.fn()
    engine.onEnd(ended)
    await engine.play()
    const tick = scheduledClick()
    for (let n = 0; n < 17; n++) tick(1 + n * 0.1)
    expect(subSets()).toContain(55)
    expect(ended).toHaveBeenCalledTimes(1)
  })

  test('auditionBass plays the row now and resolves', async () => {
    const engine = createToneEngine()
    engine.setSong(createSong())
    await expect(engine.auditionBass(2)).resolves.toBeUndefined()
    expect(subSets()).toContain(65.41)
  })
})

describe('bass sample and TUNE', () => {
  const ID_A = 'a'.repeat(64)
  const ID_B = 'b'.repeat(64)
  const sampleOf = (id: string, home = 33, fine = 0) => ({ id, buffer: fakeAudioBuffer(new Float32Array(44100)), home, fine })
  const sampleSong = (id: string): Song => {
    const base = createSong()
    return {
      ...base,
      swing: 0,
      bass: {
        ...base.bass,
        sound: { id, grit: 0.12, filter: 0.9, tail: 0.66, glide: 0.74, loop: false },
        patterns: { ...base.bass.patterns, A: { bars: 1, notes: [{ start: 0, length: 16, row: 0, slide: false }] } },
      },
    }
  }
  /** hum oscillators still sounding (no stop scheduled) */
  const hums = () => raw().oscillators.filter((o) => (o.frequency.value === 55 || o.frequency.value === 110) && o.stopAt === undefined)

  test('setBassSample with a new id rebuilds the voice; same id with a new home updates it', async () => {
    const engine = createToneEngine()
    const a = sampleOf(ID_A)
    engine.setSong(sampleSong(ID_A))
    engine.setBassSample(a)
    await engine.play()
    const tick = scheduledClick()
    tick(11)
    expect(raw().sources[0].buffer).toBe(a.buffer)
    expect(raw().filters).toHaveLength(1)

    // same sample, new home note: the same voice retunes the held note
    engine.setBassSample({ ...a, home: 35 })
    tick(11.1)
    expect(raw().filters).toHaveLength(1)
    expect(raw().sources[0].playbackRate.log.some(([fn, v]) => fn === 'target' && Math.abs(v - 2 ** (-2 / 12)) < 1e-9)).toBe(true)

    // another sample: the old voice fades and a new one is built
    const b = sampleOf(ID_B)
    engine.setSong(sampleSong(ID_B))
    engine.setBassSample(b)
    tick(11.2)
    expect(raw().filters).toHaveLength(2)
    // the old note fades out at that 16th, not left to ring
    expect(raw().sources[0].stops.at(-1)).toBeLessThanOrEqual(11.2 + 0.03)
    // the next time round, the note plays the new sample
    for (let n = 3; n <= 16; n++) tick(11 + n * 0.1)
    expect(raw().sources.at(-1)!.buffer).toBe(b.buffer)
    expect(raw().oscillators).toHaveLength(0)
  })

  test('a sample sound with no sample loaded plays 808 SUB', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    await engine.play()
    scheduledClick()(11)
    expect(raw().sources).toHaveLength(0)
    expect(raw().oscillators.map((o) => o.type)).toEqual(['sine'])
  })

  test('tune(true) twice leaves one set of hums', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    engine.setBassSample(sampleOf(ID_A, 30, 20))
    void engine.tune(true)
    await engine.tune(true)
    await engine.tune(true)
    expect(hums().map((o) => o.frequency.value).sort()).toEqual([110, 55])
    // the sample loops at the rate that makes it an A1
    const src = raw().sources.filter((s) => s.stops.every((t) => t > 1000))
    expect(src).toHaveLength(1)
    expect(src[0].loop).toBe(true)
    expect(src[0].playbackRate.value).toBeCloseTo(2 ** ((33 - 30 - 0.2) / 12), 12)
    await engine.tune(false)
    await engine.tune(false)
    expect(hums()).toHaveLength(0)
  })

  test('TUNE with 808 SUB does nothing', async () => {
    const engine = createToneEngine()
    engine.setSong(createSong())
    await engine.tune(true)
    expect(raw().oscillators).toHaveLength(0)
  })

  test('home note changes retune TUNE; another sample stops it', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    const a = sampleOf(ID_A)
    engine.setBassSample(a)
    await engine.tune(true)
    engine.setBassSample({ ...a, home: 32 })
    expect(raw().sources[0].playbackRate.log.some(([fn, v]) => fn === 'target' && Math.abs(v - 2 ** (1 / 12)) < 1e-9)).toBe(true)
    expect(hums()).toHaveLength(2)
    engine.setBassSample(null)
    expect(hums()).toHaveLength(0)
  })

  test('play() while tuning stops TUNE', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    engine.setBassSample(sampleOf(ID_A))
    await engine.tune(true)
    expect(hums()).toHaveLength(2)
    await engine.play()
    expect(hums()).toHaveLength(0)
  })

  test('auditionBass while tuning stops TUNE', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    engine.setBassSample(sampleOf(ID_A))
    await engine.tune(true)
    await engine.auditionBass(0)
    expect(hums()).toHaveLength(0)
  })

  test('TUNE while the song plays stops the song first', async () => {
    const engine = createToneEngine()
    engine.setSong(sampleSong(ID_A))
    engine.setBassSample(sampleOf(ID_A))
    await engine.play()
    await engine.tune(true)
    expect(engine.isPlaying()).toBe(false)
    expect(hums()).toHaveLength(2)
  })
})
