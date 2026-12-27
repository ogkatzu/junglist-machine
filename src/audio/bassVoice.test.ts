import { describe, expect, test } from 'vitest'
import { createBassVoice, filterHz, glideSeconds, gritDrive, tailSeconds } from './bassVoice'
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

function fakeCtx() {
  const made = { osc: [] as FakeOsc[], gain: [] as FakeGain[], shaper: [] as FakeShaper[] }
  const ctx = {
    currentTime: 0,
    destination: new FakeNode(),
    createOscillator: () => { const o = new FakeOsc(); made.osc.push(o); return o },
    createGain: () => { const g = new FakeGain(); made.gain.push(g); return g },
    createWaveShaper: () => { const w = new FakeShaper(); made.shaper.push(w); return w },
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
