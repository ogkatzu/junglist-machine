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
  const synth = { triggerAttackRelease: vi.fn(), toDestination: vi.fn() }
  synth.toDestination.mockReturnValue(synth)
  const start = vi.fn(() => {
    calls.push('Tone.start')
    return Promise.resolve()
  })
  return { calls, transport, synth, start }
})

vi.mock('tone', () => ({
  start: fake.start,
  getTransport: () => fake.transport,
  Synth: vi.fn(function () { return fake.synth }),
}))

import { createToneEngine } from './engine'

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
  fake.start.mockClear()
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
