import { describe, expect, test } from 'vitest'
import { createBassVoice, glideSeconds, mixGains, toneToCutoff } from './bassVoice'
import type { BassEvent } from './planner'

type Call = { fn: string; value: number; time: number }
class FakeParam {
  value = 0
  calls: Call[] = []
  setValueAtTime(value: number, time: number) { this.calls.push({ fn: 'set', value, time }); return this }
  linearRampToValueAtTime(value: number, time: number) { this.calls.push({ fn: 'linear', value, time }); return this }
  exponentialRampToValueAtTime(value: number, time: number) { this.calls.push({ fn: 'exp', value, time }); return this }
  cancelScheduledValues(time: number) { this.calls.push({ fn: 'cancel', value: 0, time }); return this }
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
  start() { this.started = true }
  stop() { this.stopped = true }
}
class FakeGain extends FakeNode { gain = new FakeParam() }
class FakeFilter extends FakeNode { type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam() }

function fakeCtx() {
  const made = { osc: [] as FakeOsc[], gain: [] as FakeGain[], filter: [] as FakeFilter[] }
  const ctx = {
    currentTime: 0,
    destination: new FakeNode(),
    createOscillator: () => { const o = new FakeOsc(); made.osc.push(o); return o },
    createGain: () => { const g = new FakeGain(); made.gain.push(g); return g },
    createBiquadFilter: () => { const f = new FakeFilter(); made.filter.push(f); return f },
  }
  return { ctx: ctx as unknown as BaseAudioContext, made }
}

const sound = { preset: 'rolling-reese' as const, mix: 0.6, tone: 0.35, glide: 0.2 }
const ev = (time: number, end: number, midi: number, slideFrom: number | null = null): BassEvent => ({ time, end, midi, slideFrom, short: false })
/** the amp is the gain whose first scheduled call sets the attack */
const ampOf = (made: ReturnType<typeof fakeCtx>['made']) => made.gain.find((g) => g.gain.calls.some((c) => c.fn === 'linear' && c.value === 1))!

describe('mappings', () => {
  test('toneToCutoff: 150 Hz to 2 kHz, exponential', () => {
    expect(toneToCutoff(0)).toBeCloseTo(150, 6)
    expect(toneToCutoff(1)).toBeCloseTo(2000, 6)
    expect(toneToCutoff(0.5)).toBeCloseTo(Math.sqrt(150 * 2000), 6)
  })
  test('glideSeconds: 20 ms to 250 ms, linear', () => {
    expect(glideSeconds(0)).toBeCloseTo(0.02, 9)
    expect(glideSeconds(0.5)).toBeCloseTo(0.135, 9)
    expect(glideSeconds(1)).toBeCloseTo(0.25, 9)
  })
  test('mixGains: equal power', () => {
    expect(mixGains(0)).toEqual({ sub: 1, reese: expect.closeTo(0, 9) })
    expect(mixGains(0.5).sub).toBeCloseTo(Math.SQRT1_2, 4)
    expect(mixGains(0.5).reese).toBeCloseTo(Math.SQRT1_2, 4)
    expect(mixGains(1)).toEqual({ sub: expect.closeTo(0, 9), reese: 1 })
  })
})

describe('createBassVoice', () => {
  test('builds a sine and two saws, started once, through two low-passes', () => {
    const { ctx, made } = fakeCtx()
    createBassVoice(ctx, ctx.destination, sound, 0.8)
    const types = made.osc.map((o) => o.type)
    expect(types.filter((t) => t === 'sine').length).toBeGreaterThanOrEqual(1)
    expect(types.filter((t) => t === 'sawtooth')).toHaveLength(2)
    expect(made.osc.every((o) => o.started)).toBe(true)
    expect(made.filter.filter((f) => f.type === 'lowpass')).toHaveLength(2)
  })

  test('a plain note attacks to 1 and releases by end + 31 ms', () => {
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
    expect(release.time).toBeLessThanOrEqual(1.5 + 0.031)
    const sub = made.osc.find((o) => o.type === 'sine')!
    expect(sub.frequency.calls.some((c) => c.fn === 'set' && Math.abs(c.value - 55) < 1e-6)).toBe(true)
  })

  test('a short note releases quickly, early', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play({ ...ev(0, 1, 33), short: true }, 0)
    const release = ampOf(made).gain.calls.filter((c) => c.fn === 'linear' && c.value === 0).at(-1)!
    expect(release.time).toBeCloseTo(0.12 + 0.012, 6)
  })

  test('a slide note bends the pitch and does not reattack', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play(ev(0, 0.5, 33), 0)
    const amp = ampOf(made)
    const before = amp.gain.calls.length
    v.play(ev(0.5, 1, 40, 33), 0)
    const after = amp.gain.calls.slice(before)
    const releaseAt = after.filter((c) => c.fn === 'linear' && c.value === 0)
    expect(releaseAt.every((c) => c.time > 1)).toBe(true)
    const sub = made.osc.find((o) => o.type === 'sine')!
    const ramp = sub.frequency.calls.find((c) => c.fn === 'exp')!
    expect(ramp.value).toBeCloseTo(82.4069, 3)
    expect(ramp.time).toBeCloseTo(0.5 + glideSeconds(0.2), 9)
  })

  test('a slide note after silence attacks like a plain note', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.play(ev(0, 1, 40, 33), 0)
    const sub = made.osc.find((o) => o.type === 'sine')!
    expect(sub.frequency.calls.some((c) => c.fn === 'exp')).toBe(false)
    expect(ampOf(made)).toBeDefined()
  })

  test('disconnect stops the oscillators', () => {
    const { ctx, made } = fakeCtx()
    const v = createBassVoice(ctx, ctx.destination, sound, 0.8)
    v.stopAll(0)
    v.disconnect()
    expect(made.osc.every((o) => o.stopped)).toBe(true)
  })
})
