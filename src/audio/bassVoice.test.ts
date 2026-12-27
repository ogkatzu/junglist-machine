import { describe, expect, test } from 'vitest'
import { createBassVoice, filterHz, glideSeconds, gritDrive, sampleRate, tailSeconds, type BassSample } from './bassVoice'
import { fakeAudioBuffer } from '../test/fakeAudio'
import { loopRegion } from './loopSeam'
import type { BassEvent } from './planner'

type Call = { fn: string; value: number; time: number }
class FakeParam {
  value = 0
  calls: Call[] = []
  setValueAtTime(value: number, time: number) { this.calls.push({ fn: 'set', value, time }); return this }
  linearRampToValueAtTime(value: number, time: number) { this.calls.push({ fn: 'linear', value, time }); return this }
  exponentialRampToValueAtTime(value: number, time: number) { this.calls.push({ fn: 'exp', value, time }); return this }
  cancelScheduledValues(time: number) { this.calls.push({ fn: 'cancel', value: 0, time }); return this }
  setTargetAtTime(value: number, time: number) { this.calls.push({ fn: 'target', value, time }); return this }
}
/** A param with cancelAndHoldAtTime as the Web Audio spec has it: drops events after t, holds the value at t. */
class HoldParam extends FakeParam {
  cancelAndHoldAtTime(time: number) {
    this.calls = this.calls.filter((c) => c.time <= time)
    this.calls.push({ fn: 'hold', value: 0, time })
    return this
  }
}
class FakeNode {
  connected: unknown[] = []
  connect(n: unknown) { this.connected.push(n); return n }
  disconnect() { this.connected = [] }
}
class FakeOsc extends FakeNode {
  type = 'sine'
  frequency = new FakeParam()
  detune = new FakeParam()
  started = false
  stopped = false
  stopAt: number | undefined
  start() { this.started = true }
  stop(t?: number) { this.stopped = true; this.stopAt = t }
}
class FakeGain extends FakeNode { gain = new FakeParam() }
class FakeShaper extends FakeNode { curve: Float32Array | null = null; oversample = 'none' }
class FakeSource extends FakeNode {
  buffer: AudioBuffer | null = null
  playbackRate = new FakeParam()
  loop = false
  loopStart = 0
  loopEnd = 0
  starts: number[][] = []
  stops: number[] = []
  start(...a: number[]) { this.starts.push(a) }
  stop(t = 0) { this.stops.push(t) }
}
class FakeFilter extends FakeNode { type = 'lowpass'; Q = new FakeParam(); frequency = new FakeParam() }

/** `hold`: params get cancelAndHoldAtTime, as in Chrome (the sampler tests); the 808 tests keep the plain fake */
function fakeCtx(hold = false) {
  const param = () => (hold ? new HoldParam() : new FakeParam())
  const made = { osc: [] as FakeOsc[], gain: [] as FakeGain[], shaper: [] as FakeShaper[], src: [] as FakeSource[], filter: [] as FakeFilter[] }
  const ctx = {
    currentTime: 0,
    destination: new FakeNode(),
    createOscillator: () => { const o = new FakeOsc(); made.osc.push(o); return o },
    createGain: () => { const g = new FakeGain(); g.gain = param(); made.gain.push(g); return g },
    createWaveShaper: () => { const w = new FakeShaper(); made.shaper.push(w); return w },
    createBufferSource: () => { const s = new FakeSource(); s.playbackRate = param(); made.src.push(s); return s },
    createBiquadFilter: () => { const f = new FakeFilter(); f.frequency = param(); f.Q = param(); made.filter.push(f); return f },
    createBuffer: (channels: number, length: number, rate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: (c: number) => data[c] } as unknown as AudioBuffer
    },
  }
  return { ctx: ctx as unknown as BaseAudioContext, made }
}

const sound = { id: '808-sub', grit: 0.31, filter: 1, tail: 0.41, glide: 0.2, loop: false }
const ev = (time: number, end: number, midi: number, slideFrom: number | null = null): BassEvent => ({ time, end, midi, slideFrom })
/** the amp is the gain whose first scheduled call sets the attack */
const ampOf = (made: ReturnType<typeof fakeCtx>['made']) => made.gain.find((g) => g.gain.calls.some((c) => c.fn === 'linear' && c.value === 1))!

describe('mappings', () => {
  test('gritDrive: clean to a hard drive of 8', () => {
    expect(gritDrive(0)).toBe(0)
    expect(gritDrive(0.31)).toBeCloseTo(2.48, 9)
    expect(gritDrive(1)).toBe(8)
  })
  test('tailSeconds: 10 ms to 600 ms, linear', () => {
    expect(tailSeconds(0)).toBeCloseTo(0.01, 9)
    expect(tailSeconds(0.41)).toBeCloseTo(0.2519, 9)
    expect(tailSeconds(1)).toBeCloseTo(0.6, 9)
  })
  test('glideSeconds: 20 ms to 400 ms, linear', () => {
    expect(glideSeconds(0)).toBeCloseTo(0.02, 9)
    expect(glideSeconds(0.5)).toBeCloseTo(0.21, 9)
    expect(glideSeconds(1)).toBeCloseTo(0.4, 9)
  })
  test('filterHz: 80 Hz to 8 kHz, exponential', () => {
    expect(filterHz(0)).toBe(80)
    expect(filterHz(1)).toBeCloseTo(8000, 6)
    expect(filterHz(0.9)).toBeCloseTo(5048, 0)
  })
})

describe('createBassVoice', () => {
  test('builds one sine, started once, through an oversampled saturation curve', () => {
    const { ctx, made } = fakeCtx()
    createBassVoice(ctx, ctx.destination, sound, 0.8)
    expect(made.osc.map((o) => o.type)).toEqual(['sine'])
    expect(made.osc[0].started).toBe(true)
    expect(made.shaper).toHaveLength(1)
    expect(made.shaper[0].oversample).toBe('4x')
    const c = made.shaper[0].curve!
    expect(c[0]).toBeCloseTo(-1, 3)
    expect(c[c.length - 1]).toBeCloseTo(1, 3)
  })

  test('a plain note attacks to 1 and releases over the TAIL', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play(ev(0.1, 0.5, 33), 1)
    const amp = ampOf(made)
    const calls = amp.gain.calls
    const attack = calls.find((c) => c.fn === 'linear' && c.value === 1)!
    expect(attack.time).toBeGreaterThanOrEqual(1.1)
    expect(attack.time).toBeLessThan(1.12)
    const release = calls.filter((c) => c.fn === 'linear' && c.value === 0).at(-1)!
    expect(release.time).toBeGreaterThan(1.5)
    expect(release.time).toBeCloseTo(1.5 + tailSeconds(0.41), 6)
    const sub = made.osc.find((o) => o.type === 'sine')!
    expect(sub.frequency.calls.some((c) => c.fn === 'set' && Math.abs(c.value - 55) < 1e-6)).toBe(true)
  })

  test('a slide note bends the pitch and does not reattack', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play(ev(0, 0.5, 33), 0)
    const amp = ampOf(made)
    const before = amp.gain.calls.length
    v.play(ev(0.5, 1, 40, 33), 0)
    const after = amp.gain.calls.slice(before)
    // the first note's TAIL is cut by the slide, and nothing drops to silence before the new note ends
    const releaseAt = after.filter((c) => c.fn === 'linear' && c.value === 0)
    expect(releaseAt.every((c) => c.time >= 1)).toBe(true)
    const sub = made.osc.find((o) => o.type === 'sine')!
    const ramp = sub.frequency.calls.find((c) => c.fn === 'exp')!
    expect(ramp.value).toBeCloseTo(82.4069, 3)
    expect(ramp.time).toBeCloseTo(0.5 + glideSeconds(0.2), 9)
  })

  test('a plain note right after a short slide keeps the bend of the slide before it', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, { ...sound, glide: 0.4 }, 0.8)
    v.play(ev(0, 0.088, 33), 0)
    v.play(ev(0.088, 0.176, 40, 33), 0)
    v.play(ev(0.176, 0.5, 33), 0)
    const sub = made.osc.find((o) => o.type === 'sine')!
    const bend = sub.frequency.calls.find((c) => c.fn === 'exp')!
    // nothing scheduled later wipes the bend out: no cancel at or before its end without a hold in its place
    const wiped = sub.frequency.calls.some((c) => c.fn === 'cancel' && c.time <= bend.time && c.time > 0.088 && !sub.frequency.calls.some((h) => h.fn === 'set' && h.time === c.time))
    expect(wiped).toBe(false)
  })

  test('a slide note after silence attacks like a plain note', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play(ev(0, 1, 40, 33), 0)
    const sub = made.osc.find((o) => o.type === 'sine')!
    expect(sub.frequency.calls.some((c) => c.fn === 'exp')).toBe(false)
    expect(ampOf(made)).toBeDefined()
  })

  test('update moves the level and GRIT on the running voice, without new nodes', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    const nodes = made.osc.length + made.gain.length + made.shaper.length
    v.update({ ...sound, grit: 1 }, 0, 2)
    expect(made.osc.length + made.gain.length + made.shaper.length).toBe(nodes)
    const targets = (p: FakeParam) => p.calls.filter((c) => c.fn === 'target' && c.time === 2)
    // the drive into the curve goes to full (1 = the curve's own drive of 8), and the lane level to 0 (muted)
    expect(made.gain.some((g) => targets(g.gain).some((c) => c.value === 1))).toBe(true)
    expect(made.gain.some((g) => targets(g.gain).some((c) => c.value === 0))).toBe(true)
  })

  test('update changes the TAIL of the next note', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.update({ ...sound, tail: 1 }, 0.8, 0)
    v.play(ev(0, 0.5, 33), 0)
    const release = ampOf(made).gain.calls.filter((c) => c.fn === 'linear' && c.value === 0).at(-1)!
    expect(release.time).toBeCloseTo(0.5 + 0.6, 6)
  })

  test('update changes how long the next slide bends', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.update({ ...sound, glide: 1 }, 0.8, 0)
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(0.5, 1, 40, 33), 0)
    const ramp = made.osc.find((o) => o.type === 'sine')!.frequency.calls.find((c) => c.fn === 'exp')!
    expect(ramp.time).toBeCloseTo(0.5 + glideSeconds(1), 9)
  })

  test('disconnect(at) stops the oscillators on the audio clock', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.stopAll(3)
    v.disconnect(3.02)
    expect(made.osc.every((o) => o.stopAt === 3.02)).toBe(true)
  })

  test('disconnect stops the oscillators', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.stopAll(0)
    v.disconnect()
    expect(made.osc.every((o) => o.stopped)).toBe(true)
  })
})

/** a generated sine, `seconds` long, at 1000 Hz sample rate so it stays small */
function sine(seconds: number): AudioBuffer {
  const rate = 1000
  const data = Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => Math.sin((2 * Math.PI * 55 * i) / rate))
  return fakeAudioBuffer(data, rate)
}
const sampleSound = { id: 'a'.repeat(64), grit: 0.12, filter: 0.9, tail: 0.66, glide: 0.74, loop: false }
const smp = (over: Partial<BassSample> = {}): BassSample => ({ id: 'a'.repeat(64), buffer: sine(2), home: 33, fine: 0, ...over })
/** the note gain a source feeds */
const gainOf = (src: FakeSource) => src.connected[0] as FakeGain

describe('sampler voice', () => {
  test('sampleRate: higher note plays faster, FINE nudges it', () => {
    expect(sampleRate(45, { home: 33, fine: 0 })).toBe(2)
    expect(sampleRate(33, { home: 30, fine: -20 })).toBeCloseTo(2 ** ((33 - 30 + 0.2) / 12), 12)
  })

  test('sample note plays at the right rate', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 45), 0)
    expect(made.src).toHaveLength(1)
    expect(made.src[0].playbackRate.value).toBe(2)
    // also scheduled at the note, so a later bend starts there and not at schedule time
    expect(made.src[0].playbackRate.calls).toContainEqual({ fn: 'set', value: 2, time: 0 })
    expect(made.src[0].starts[0][0]).toBe(0)
    const { ctx: c2, made: m2 } = fakeCtx(true)
    createBassVoice(c2, c2.destination, sampleSound, 0.8, smp({ home: 30, fine: -20 })).play(ev(0, 0.5, 33), 0)
    expect(m2.src[0].playbackRate.value).toBeCloseTo(2 ** ((33 - 30 + 0.2) / 12), 12)
  })

  test('builds no oscillator, and feeds a low-pass with Q 0.7 into the saturation curve', () => {
    const { ctx, made } = fakeCtx(true)
    createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    expect(made.osc).toHaveLength(0)
    expect(made.filter).toHaveLength(1)
    expect(made.filter[0].type).toBe('lowpass')
    expect(made.filter[0].Q.value).toBe(0.7)
    expect(made.shaper).toHaveLength(1)
    expect(made.shaper[0].oversample).toBe('4x')
  })

  test('a new note cuts the last', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(0.25, 0.5, 36), 0)
    expect(made.src).toHaveLength(2)
    const first = gainOf(made.src[0]).gain.calls
    const cut = first.filter((c) => c.fn === 'linear' && c.value === 0 && c.time >= 0.25)
    expect(cut.some((c) => c.time <= 0.25 + 0.003 + 1e-9)).toBe(true)
    expect(made.src[0].stops.at(-1)!).toBeLessThanOrEqual(0.25 + 0.003 + 1e-9)
    expect(made.src[1].starts[0][0]).toBe(0.25)
  })

  test('a note releases over the TAIL, then its source stops', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0.1, 0.5, 33), 1)
    const calls = gainOf(made.src[0]).gain.calls
    const attack = calls.find((c) => c.fn === 'linear' && c.value === 1)!
    expect(attack.time).toBeCloseTo(1.1 + 0.003, 9)
    const release = calls.filter((c) => c.fn === 'linear' && c.value === 0).at(-1)!
    expect(release.time).toBeCloseTo(1.5 + tailSeconds(0.66), 9)
    expect(made.src[0].stops.at(-1)!).toBeGreaterThanOrEqual(release.time)
  })

  test('slide bends the sounding source', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(0.5, 1, 40, 33), 0)
    expect(made.src).toHaveLength(1)
    const rate = made.src[0].playbackRate.calls
    const at = rate.findIndex((c) => c.fn === 'exp')
    const ramp = rate[at]
    // the bend starts at the slide, from the rate the note is playing at
    expect(rate.slice(0, at).at(-1)).toEqual({ fn: 'set', value: 1, time: 0.5 })
    expect(ramp.value).toBeCloseTo(2 ** (7 / 12), 12)
    expect(ramp.time).toBeCloseTo(0.5 + glideSeconds(0.74), 12)
    // the gain stays up, and the release moves to the new note's end
    const calls = gainOf(made.src[0]).gain.calls
    const release = calls.filter((c) => c.fn === 'linear' && c.value === 0).at(-1)!
    expect(release.time).toBeCloseTo(1 + tailSeconds(0.66), 9)
    expect(made.src[0].stops.at(-1)!).toBeCloseTo(1 + tailSeconds(0.66) + 0.01, 9)
  })

  test('slide after a ONCE sample ran out starts fresh', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp({ buffer: sine(0.5) }))
    v.play(ev(0, 2, 33), 0)
    v.play(ev(1, 1.5, 36, 33), 0)
    expect(made.src).toHaveLength(2)
    expect(made.src[1].starts[0][0]).toBe(1)
  })

  test('slide on a LOOP sample keeps bending after the sample length', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, { ...sampleSound, loop: true }, 0.8, smp({ buffer: sine(0.5) }))
    v.play(ev(0, 2, 33), 0)
    v.play(ev(1, 1.5, 36, 33), 0)
    expect(made.src).toHaveLength(1)
  })

  test('LOOP loops the seamed middle', () => {
    const { ctx, made } = fakeCtx(true)
    const s = smp()
    const v = createBassVoice(ctx, ctx.destination, { ...sampleSound, loop: true }, 0.8, s)
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(1, 1.5, 33), 0)
    const src = made.src[0]
    const region = loopRegion(s.buffer.duration)
    expect(src.loop).toBe(true)
    expect(src.loopStart).toBe(region.start)
    expect(src.loopEnd).toBe(region.end)
    expect(src.buffer).not.toBe(s.buffer)
    expect(src.buffer!.length).toBe(s.buffer.length)
    // made once per voice
    expect(made.src[1].buffer).toBe(src.buffer)
  })

  test('a new voice for the same sample reuses its seamed copy', () => {
    const { ctx, made } = fakeCtx(true)
    const s = smp()
    for (let k = 0; k < 2; k++) createBassVoice(ctx, ctx.destination, { ...sampleSound, loop: true }, 0.8, s).play(ev(0, 0.5, 33), 0)
    expect(made.src[1].buffer).toBe(made.src[0].buffer)
  })

  test('ONCE plays once', () => {
    const { ctx, made } = fakeCtx(true)
    const s = smp()
    createBassVoice(ctx, ctx.destination, sampleSound, 0.8, s).play(ev(0, 0.5, 33), 0)
    expect(made.src[0].loop).toBe(false)
    expect(made.src[0].buffer).toBe(s.buffer)
  })

  test('ONCE / LOOP change takes effect from the next note', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.update({ ...sampleSound, loop: true }, 0.8, 0.2)
    expect(made.src[0].loop).toBe(false)
    v.play(ev(1, 1.5, 33), 0)
    expect(made.src[1].loop).toBe(true)
  })

  test('filter follows FILTER', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    expect(made.filter[0].frequency.value).toBeCloseTo(filterHz(0.9), 9)
    v.update({ ...sampleSound, filter: 0.5 }, 0.8, 2)
    expect(made.filter[0].frequency.calls).toContainEqual({ fn: 'target', value: filterHz(0.5), time: 2 })
  })

  test('update moves GRIT and level on the sampler too, without new nodes', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    const nodes = made.gain.length + made.filter.length + made.shaper.length + made.src.length
    v.update({ ...sampleSound, grit: 1 }, 0, 2)
    expect(made.gain.length + made.filter.length + made.shaper.length + made.src.length).toBe(nodes)
    const targets = (p: FakeParam) => p.calls.filter((c) => c.fn === 'target' && c.time === 2)
    expect(made.gain.some((g) => targets(g.gain).some((c) => c.value === 1))).toBe(true)
    expect(made.gain.some((g) => targets(g.gain).some((c) => c.value === 0))).toBe(true)
  })

  test('update retunes a held note', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 1, 33), 0)
    v.update(sampleSound, 0.8, 0.5, smp({ home: 32 }))
    const target = made.src[0].playbackRate.calls.find((c) => c.fn === 'target')!
    expect(target.value).toBeCloseTo(2 ** (1 / 12), 12)
    expect(target.time).toBe(0.5)
    // and the next note uses the new home note
    v.play(ev(2, 2.5, 33), 0)
    expect(made.src[1].playbackRate.value).toBeCloseTo(2 ** (1 / 12), 12)
  })

  test('a retune before a scheduled slide keeps the slide', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(0.5, 1, 40, 33), 0)
    v.update(sampleSound, 0.8, 0.3, smp({ home: 32 }))
    const rate = made.src[0].playbackRate.calls
    expect(rate.some((c) => c.fn === 'exp' && c.time > 0.5)).toBe(true)
    expect(rate.some((c) => c.fn === 'target')).toBe(false)
    // the next note uses the new home note
    v.play(ev(2, 2.5, 33), 0)
    expect(made.src[1].playbackRate.value).toBeCloseTo(2 ** (1 / 12), 12)
  })

  test('update ignores another sample (a new sound builds a new voice)', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 1, 33), 0)
    v.update(sampleSound, 0.8, 0.5, smp({ id: 'b'.repeat(64), home: 20 }))
    expect(made.src[0].playbackRate.calls.some((c) => c.fn === 'target')).toBe(false)
  })

  test('stopAll fades and stops every live source, and is safe twice', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.play(ev(0.5, 1, 36), 0)
    v.stopAll(0.6)
    v.stopAll(0.6)
    expect(made.src.every((s) => s.stops.at(-1)! <= 0.61 + 1e-9)).toBe(true)
    const g = gainOf(made.src[1]).gain.calls
    expect(g.at(-1)).toEqual({ fn: 'linear', value: 0, time: 0.61 })
    // the next note starts fresh, even as a slide
    v.play(ev(1, 1.5, 40, 36), 0)
    expect(made.src).toHaveLength(3)
  })

  test('disconnect stops live sources and is safe twice', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sampleSound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    v.disconnect(0.3)
    expect(made.src[0].stops.at(-1)).toBe(0.3)
    v.stopAll(0.2)
    v.disconnect(0.22)
    // never stops later than the fade already set
    expect(made.src[0].stops.at(-1)).toBeCloseTo(0.21, 9)
    v.disconnect()
    v.disconnect()
    expect(made.src[0].stops.at(-1)).toBe(0)
  })

  test('808 SUB ignores a sample', () => {
    const { ctx, made } = fakeCtx(true)
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8, smp())
    v.play(ev(0, 0.5, 33), 0)
    expect(made.osc).toHaveLength(1)
    expect(made.src).toHaveLength(0)
    expect(made.filter).toHaveLength(0)
  })
})
