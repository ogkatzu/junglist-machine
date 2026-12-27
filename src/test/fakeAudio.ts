/** A minimal AudioBuffer stand-in for jsdom tests (mono). */
export function fakeAudioBuffer(samples: Float32Array, sampleRate = 44100): AudioBuffer {
  return {
    sampleRate,
    length: samples.length,
    duration: samples.length / sampleRate,
    numberOfChannels: 1,
    getChannelData: () => samples,
  } as unknown as AudioBuffer
}

/** An AudioParam that writes its automation to `log`. */
function fakeParam(log: [string, number, number][]) {
  return {
    value: 0,
    setValueAtTime: (v: number, t: number) => void log.push(['set', v, t]),
    linearRampToValueAtTime: (v: number, t: number) => void log.push(['ramp', v, t]),
    exponentialRampToValueAtTime: (v: number, t: number) => void log.push(['exp', v, t]),
    cancelScheduledValues: (t: number) => void log.push(['cancel', 0, t]),
    setTargetAtTime: (v: number, t: number) => void log.push(['target', v, t]),
  }
}

/** What a fake offline render was asked to play. */
export interface FakeSource {
  buffer: AudioBuffer | null
  playbackRate: { value: number; log: [string, number, number][] }
  loop?: boolean
  starts: number[][]
  stops: number[]
  gain: [string, number, number][]
}

/**
 * A stand-in for OfflineAudioContext: records the sources it is given and the suspend points, then
 * "renders" a stereo buffer whose first sample is `level` on both channels.
 */
export class FakeOfflineContext {
  sources: FakeSource[] = []
  suspends: number[] = []
  destination = {}
  private waiting: { time: number; resolve: () => void }[] = []
  numberOfChannels: number
  length: number
  sampleRate: number
  private level: number
  /** set to hold the render open until the test calls it */
  gate: Promise<void> | null = null
  constructor(numberOfChannels: number, length: number, sampleRate: number, level = 0.5) {
    this.numberOfChannels = numberOfChannels
    this.length = length
    this.sampleRate = sampleRate
    this.level = level
  }
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c] } as unknown as AudioBuffer
  }
  createBufferSource() {
    const rate: [string, number, number][] = []
    const src: FakeSource & Record<string, unknown> = {
      buffer: null,
      playbackRate: { ...fakeParam(rate), value: 1, log: rate },
      starts: [],
      stops: [],
      gain: [],
      // the gain node a source feeds: its automation is what the test reads
      connect: (n: { log?: [string, number, number][] }) => {
        if (n.log) src.gain = n.log
        return n
      },
      start: (...a: number[]) => void src.starts.push(a),
      stop: (t: number) => void src.stops.push(t),
    }
    this.sources.push(src)
    return src
  }
  createGain() {
    const gain: [string, number, number][] = []
    const node = {
      gain: fakeParam(gain),
      connect: (n: unknown) => n,
      disconnect: () => {},
      log: gain,
    }
    this.gains.push(node)
    return node
  }
  /** every gain node made, in order */
  gains: { gain: { value: number }; log: [string, number, number][] }[] = []
  /** oscillators the bass voice made */
  oscillators: { type: string; frequency: { value: number; log: [string, number, number][] }; started: boolean; stopAt?: number }[] = []
  createOscillator() {
    const freq: [string, number, number][] = []
    const osc = {
      type: 'sine',
      frequency: { ...fakeParam(freq), log: freq },
      detune: fakeParam([]),
      started: false,
      connect: (n: unknown) => n,
      disconnect: () => {},
      start: () => void (osc.started = true),
      stopAt: undefined as number | undefined,
      stop: (t?: number) => void (osc.stopAt = t ?? 0),
    }
    this.oscillators.push(osc)
    return osc
  }
  createWaveShaper() {
    return { curve: null as Float32Array | null, oversample: 'none', connect: (n: unknown) => n, disconnect: () => {} }
  }
  /** filters the sampler voice made: one per voice */
  filters: { frequency: { value: number } }[] = []
  createBiquadFilter() {
    const f = { type: 'lowpass', frequency: fakeParam([]), Q: fakeParam([]), connect: (n: unknown) => n, disconnect: () => {} }
    this.filters.push(f)
    return f
  }
  suspend(time: number): Promise<void> {
    this.suspends.push(time)
    return new Promise((resolve) => this.waiting.push({ time, resolve }))
  }
  resume(): Promise<void> {
    return Promise.resolve()
  }
  async startRendering(): Promise<AudioBuffer> {
    if (this.gate) await this.gate
    for (const w of [...this.waiting].sort((a, b) => a.time - b.time)) {
      w.resolve()
      // let the suspend handler run before the render carries on
      await new Promise((r) => setTimeout(r, 0))
    }
    const out = this.createBuffer(this.numberOfChannels, this.length, this.sampleRate)
    for (let c = 0; c < out.numberOfChannels; c++) if (this.length) out.getChannelData(c)[0] = this.level
    return out
  }
}

/** Firefox: an offline context that can't pause mid-render. */
export class NoSuspendOfflineContext extends FakeOfflineContext {
  declare suspend: never
  constructor(channels: number, length: number, rate: number) {
    super(channels, length, rate)
    Object.defineProperty(this, 'suspend', { value: undefined })
  }
}

/** A browser that refuses every pause point (e.g. two land on the same block). */
export class RefusingOfflineContext extends FakeOfflineContext {
  suspend(time: number): Promise<void> {
    this.suspends.push(time)
    return Promise.reject(new DOMException('cannot suspend', 'InvalidStateError'))
  }
}
