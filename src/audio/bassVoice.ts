import { SUB_808, type BassSound } from '../model/bass'
import { loopRegion, seamChannels } from './loopSeam'
import type { BassEvent } from './planner'

/**
 * The bass voice, drawn with plain Web Audio nodes on any BaseAudioContext, so live playback
 * (Tone's raw context) and export (OfflineAudioContext) build the identical sound.
 *
 *   808 sub: sine ─ amp (notes, TAIL) ─ drive (GRIT) ─ saturation curve ─ make-up ─ lane level ─ out
 *   sample:  per note: buffer source (speed) ─ note gain (attack, TAIL) ─┐
 *            low-pass (FILTER, Q 0.7) ─ drive (GRIT) ─ saturation curve ─ make-up ─ lane level ─ out
 *
 * Picked by ear in the sound lab (2026-12-21): a saturated sine with a 0.25 s tail and a 0.12 s glide.
 * GRIT moves a gain in front of one fixed curve, so it changes smoothly while a note sounds.
 * A sample plays like an old sampler: a higher note plays it faster, and a slide bends the sounding sample.
 */

const ATTACK = 0.005
/** a sample note's attack, as in the sample lab (808 SUB keeps ATTACK) */
const SAMPLE_ATTACK = 0.003
/** a retriggered note dips to silence this fast before its attack, so nothing clicks */
const DIP = 0.003
/** the hardest drive GRIT reaches; the curve is tanh(MAX_DRIVE * x) */
const MAX_DRIVE = 8
/** below this the drive is as good as clean, and the make-up gain stays finite */
const MIN_DRIVE = 0.05
const CURVE_POINTS = 8192
/** headroom against the break, matched to the sound lab's level */
const LEVEL = 0.55

/** GRIT 0..1 → drive 0..8 (0.31 → 2.48, the sound lab's 2.5). */
export function gritDrive(grit: number): number {
  return MAX_DRIVE * Math.min(1, Math.max(0, grit))
}

/** TAIL 0..1 → 10 ms to 600 ms of ring after a note ends (0.41 → about 0.25 s). */
export function tailSeconds(tail: number): number {
  return 0.01 + 0.59 * Math.min(1, Math.max(0, tail))
}

/** GLIDE 0..1 → 20 ms to 400 ms per slide (0.26 → about 0.12 s, the 808 SUB's start). */
export function glideSeconds(glide: number): number {
  return 0.02 + 0.38 * Math.min(1, Math.max(0, glide))
}

/** FILTER 0..1 → 80 Hz to 8 kHz, exponential. */
export function filterHz(filter: number): number {
  return 80 * 100 ** Math.min(1, Math.max(0, filter))
}

const mtof = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** tanh(MAX_DRIVE * u) over u in -1..1, normalised to ±1 at the ends. */
function saturationCurve(): Float32Array<ArrayBuffer> {
  const c = new Float32Array(CURVE_POINTS)
  const norm = Math.tanh(MAX_DRIVE)
  for (let i = 0; i < CURVE_POINTS; i++) c[i] = Math.tanh(MAX_DRIVE * ((i / (CURVE_POINTS - 1)) * 2 - 1)) / norm
  return c
}

/** The gain in front of the curve, and the make-up gain after it, for a GRIT value. */
function driveGains(grit: number): { pre: number; post: number } {
  const k = Math.max(MIN_DRIVE, gritDrive(grit))
  // the curve gives tanh(k x) / tanh(8); bring a full-scale note back to 1, then trim hot settings a touch
  return { pre: k / MAX_DRIVE, post: (Math.tanh(MAX_DRIVE) / Math.tanh(k)) / (1 + k * 0.08) }
}

/** A library sample, decoded, with the note it plays at its own speed. */
export interface BassSample {
  id: string
  buffer: AudioBuffer
  /** MIDI note the sample sounds at rate 1 */
  home: number
  /** -50..50 hundredths of a note, added to the home note */
  fine: number
}

/** How fast a sample plays for a note: an octave up is twice as fast. */
export function sampleRate(midi: number, s: Pick<BassSample, 'home' | 'fine'>): number {
  return 2 ** ((midi - s.home - s.fine / 100) / 12)
}

export interface BassVoice {
  /** plays one event; its time and end are seconds after `offset` on the context's clock */
  play(e: BassEvent, offset: number): void
  /** fades out whatever is sounding from `at` */
  stopAll(at: number): void
  /**
   * Moves to new fader values and lane level from `at`, smoothly, without cutting a held note.
   * A sampler voice also retunes a held note to the sample's new home note / FINE. A sample with
   * another id is ignored: another sound builds a new voice (the caller fades the old one).
   */
  update(sound: BassSound, gain: number, at: number, sample?: BassSample | null): void
  /** stops the oscillator or sources at `at` (now when left out) and lets the voice go */
  disconnect(at?: number): void
}

/** how quickly a fader or MUTE change settles, in seconds (time constant) */
const SETTLE = 0.01

type Param = AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam }

/** Freezes a param at t and drops what comes after, so the next ramp starts from where it really is. */
function hold(p: Param, t: number, estimate: number) {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(t)
  else {
    p.cancelScheduledValues(t)
    p.setValueAtTime(estimate, t)
  }
}

/** drive (GRIT) ─ saturation curve ─ make-up ─ lane level ─ out: the end of the chain both voices share */
function driveChain(ctx: BaseAudioContext, out: AudioNode, sound: BassSound, gain: number) {
  const drives = driveGains(sound.grit)
  const pre = ctx.createGain()
  pre.gain.value = drives.pre
  const shaper = ctx.createWaveShaper()
  shaper.curve = saturationCurve()
  shaper.oversample = '4x'
  const post = ctx.createGain()
  post.gain.value = drives.post
  const level = ctx.createGain()
  level.gain.value = gain * LEVEL

  pre.connect(shaper)
  shaper.connect(post)
  post.connect(level)
  level.connect(out)
  return {
    input: pre as AudioNode,
    level,
    update(next: BassSound, nextGain: number, at: number) {
      const d = driveGains(next.grit)
      pre.gain.setTargetAtTime(d.pre, at, SETTLE)
      post.gain.setTargetAtTime(d.post, at, SETTLE)
      level.gain.setTargetAtTime(nextGain * LEVEL, at, SETTLE)
    },
  }
}

/**
 * The bass voice for a sound: 808 SUB's sine (also when there is no sample), or the sampler for a
 * library sample.
 */
export function createBassVoice(
  ctx: BaseAudioContext,
  out: AudioNode,
  sound: BassSound,
  gain: number,
  sample?: BassSample | null,
): BassVoice {
  if (!sample || sound.id === SUB_808) return create808Voice(ctx, out, sound, gain)
  return createSamplerVoice(ctx, out, sound, gain, sample)
}

function create808Voice(ctx: BaseAudioContext, out: AudioNode, sound: BassSound, gain: number): BassVoice {
  const sub = ctx.createOscillator()
  sub.type = 'sine'
  const amp = ctx.createGain()
  amp.gain.value = 0
  const chain = driveChain(ctx, out, sound, gain)

  sub.connect(amp)
  amp.connect(chain.input)
  sub.start(0)

  let glide = glideSeconds(sound.glide)
  let tail = tailSeconds(sound.tail)
  /** the last note's pitch, when its release starts, when it is silent */
  let last = { freq: 0, relStart: -Infinity, relEnd: -Infinity, rel: tail }
  const ampAt = (t: number) => {
    if (t <= last.relStart) return 1
    if (t >= last.relEnd) return 0
    return 1 - (t - last.relStart) / last.rel
  }

  return {
    play(e, offset) {
      const start = offset + e.time
      const end = Math.max(start + ATTACK + DIP, offset + e.end)
      const freq = mtof(e.midi)
      const g = amp.gain as Param
      const f = sub.frequency as Param
      const sliding = e.slideFrom !== null && last.freq > 0 && start <= last.relEnd
      if (sliding) {
        hold(f, start, last.freq)
        f.exponentialRampToValueAtTime(freq, start + glide)
        hold(g, start, ampAt(start))
        g.linearRampToValueAtTime(1, start + ATTACK)
      } else {
        hold(g, start, ampAt(start))
        g.linearRampToValueAtTime(0, start + DIP)
        // freeze the pitch where it is (a slide before may still be bending), never drop its bend
        hold(f, start, last.freq)
        f.setValueAtTime(freq, start + DIP)
        g.linearRampToValueAtTime(1, start + DIP + ATTACK)
      }
      g.setValueAtTime(1, end)
      g.linearRampToValueAtTime(0, end + tail)
      last = { freq, relStart: end, relEnd: end + tail, rel: tail }
    },
    stopAll(at) {
      const g = amp.gain as Param
      hold(g, at, ampAt(at))
      g.linearRampToValueAtTime(0, at + 0.01)
      last = { ...last, relStart: Math.min(last.relStart, at), relEnd: Math.min(last.relEnd, at + 0.01), rel: 0.01 }
    },
    update(next, nextGain, at) {
      chain.update(next, nextGain, at)
      glide = glideSeconds(next.glide)
      tail = tailSeconds(next.tail)
    },
    disconnect(at) {
      try {
        if (at === undefined) sub.stop()
        else sub.stop(at)
      } catch {
        /* already stopped */
      }
      if (at === undefined) chain.level.disconnect()
    },
  }
}

/** One sample note: its source, its gain, and where the source should be, to know if it still sounds. */
interface SampleNote {
  src: AudioBufferSourceNode
  gain: GainNode
  midi: number
  loop: boolean
  /** the rate bends from `rateFrom` at `since` to `rateTo` at `bendEnd` (exponential, position taken as linear) */
  since: number
  posAtSince: number
  rateFrom: number
  rateTo: number
  bendEnd: number
  relStart: number
  relEnd: number
  rel: number
  stopAt: number
}

const rateAt = (n: SampleNote, t: number) => {
  if (t <= n.since) return n.rateFrom
  if (t >= n.bendEnd) return n.rateTo
  return n.rateFrom * (n.rateTo / n.rateFrom) ** ((t - n.since) / (n.bendEnd - n.since))
}

/** seconds into the sample the source should be at t */
const posAt = (n: SampleNote, t: number) => {
  const dt = t - n.since
  const g = n.bendEnd - n.since
  if (g <= 0) return n.posAtSince + dt * n.rateTo
  if (dt <= g) return n.posAtSince + dt * n.rateFrom + ((n.rateTo - n.rateFrom) * dt * dt) / (2 * g)
  return n.posAtSince + (g * (n.rateFrom + n.rateTo)) / 2 + (dt - g) * n.rateTo
}

const ampAtNote = (n: SampleNote, t: number) => {
  if (t <= n.relStart) return 1
  if (t >= n.relEnd) return 0
  return 1 - (t - n.relStart) / n.rel
}

function stopSource(n: SampleNote, t: number) {
  n.stopAt = t
  try {
    // the latest stop() call is the one that counts
    n.src.stop(t)
  } catch {
    /* already stopped */
  }
}

/** each sample's seamed loop copy, made once and shared by every voice (and TUNE) that plays it */
const seamedCopies = new WeakMap<AudioBuffer, AudioBuffer>()

function createSamplerVoice(
  ctx: BaseAudioContext,
  out: AudioNode,
  sound: BassSound,
  gain: number,
  sample: BassSample,
): BassVoice {
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 0.7
  filter.frequency.value = filterHz(sound.filter)
  const chain = driveChain(ctx, out, sound, gain)
  filter.connect(chain.input)

  const id = sample.id
  const buffer = sample.buffer
  let tune = { home: sample.home, fine: sample.fine }
  let glide = glideSeconds(sound.glide)
  let tail = tailSeconds(sound.tail)
  let loop = sound.loop
  /** the sounding (or last) note, and every source not yet stopped */
  let last: SampleNote | null = null
  let live: SampleNote[] = []

  /** the copy of the sample whose loop seam is cross-faded, made the first time a note loops */
  function loopBuffer(): AudioBuffer {
    const cached = seamedCopies.get(buffer)
    if (cached) return cached
    const region = loopRegion(buffer.duration)
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
    const copy = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
    seamChannels(channels, buffer.sampleRate, region).forEach((ch, c) => copy.getChannelData(c).set(ch))
    seamedCopies.set(buffer, copy)
    return copy
  }

  const sounding = (n: SampleNote | null, t: number): n is SampleNote =>
    n !== null && t <= n.relEnd && (n.loop || posAt(n, t) < buffer.duration)

  /** schedules the hold at the end of a note and its release over the TAIL, and stops the source after */
  function release(n: SampleNote, end: number) {
    const g = n.gain.gain
    g.setValueAtTime(1, end)
    g.linearRampToValueAtTime(0, end + tail)
    n.relStart = end
    n.relEnd = end + tail
    n.rel = tail
    stopSource(n, end + tail + 0.01)
  }

  return {
    play(e, offset) {
      const start = offset + e.time
      const end = Math.max(start + SAMPLE_ATTACK + DIP, offset + e.end)
      const rate = sampleRate(e.midi, tune)
      live = live.filter((n) => n.stopAt > start)
      if (e.slideFrom !== null && sounding(last, start)) {
        // bend the sounding sample to the new note: no new hit
        const n = last
        const r = n.src.playbackRate as Param
        const from = rateAt(n, start)
        n.posAtSince = posAt(n, start)
        hold(r, start, from)
        // an anchor at the slide, so the bend starts here even when the param had nothing scheduled
        r.setValueAtTime(from, start)
        r.exponentialRampToValueAtTime(rate, start + glide)
        Object.assign(n, { midi: e.midi, since: start, rateFrom: from, rateTo: rate, bendEnd: start + glide })
        const g = n.gain.gain as Param
        hold(g, start, ampAtNote(n, start))
        g.linearRampToValueAtTime(1, start + SAMPLE_ATTACK)
        release(n, end)
        return
      }
      if (last && start < last.stopAt) {
        // the last note dips to silence and stops, so nothing clicks
        const g = last.gain.gain as Param
        hold(g, start, ampAtNote(last, start))
        g.linearRampToValueAtTime(0, start + DIP)
        stopSource(last, start + DIP)
      }
      const src = ctx.createBufferSource()
      if (loop) {
        const region = loopRegion(buffer.duration)
        src.buffer = loopBuffer()
        src.loop = true
        src.loopStart = region.start
        src.loopEnd = region.end
      } else src.buffer = buffer
      src.playbackRate.value = rate
      // scheduled too: a ramp starts from the last event, and with none it starts at schedule time
      src.playbackRate.setValueAtTime(rate, start)
      const noteGain = ctx.createGain()
      noteGain.gain.setValueAtTime(0, start)
      noteGain.gain.linearRampToValueAtTime(1, start + SAMPLE_ATTACK)
      src.connect(noteGain)
      noteGain.connect(filter)
      src.start(start, 0)
      const n: SampleNote = {
        src, gain: noteGain, midi: e.midi, loop,
        since: start, posAtSince: 0, rateFrom: rate, rateTo: rate, bendEnd: start,
        relStart: end, relEnd: end + tail, rel: tail, stopAt: Infinity,
      }
      release(n, end)
      last = n
      live.push(n)
    },
    stopAll(at) {
      for (const n of live) {
        const g = n.gain.gain as Param
        hold(g, at, ampAtNote(n, at))
        g.linearRampToValueAtTime(0, at + 0.01)
        stopSource(n, Math.min(n.stopAt, at + 0.01))
      }
      last = null
    },
    update(next, nextGain, at, nextSample) {
      chain.update(next, nextGain, at)
      filter.frequency.setTargetAtTime(filterHz(next.filter), at, SETTLE)
      glide = glideSeconds(next.glide)
      tail = tailSeconds(next.tail)
      loop = next.loop
      // another sample is another voice (the caller builds it); only this sample's tuning moves here
      if (!nextSample || nextSample.id !== id) return
      if (nextSample.home === tune.home && nextSample.fine === tune.fine) return
      tune = { home: nextSample.home, fine: nextSample.fine }
      // a note (or its slide) still to come keeps what is scheduled; the next note uses the new tuning
      if (!last || at > last.relEnd || at < last.since) return
      const n = last
      const rate = sampleRate(n.midi, tune)
      const r = n.src.playbackRate as Param
      n.posAtSince = posAt(n, at)
      hold(r, at, rateAt(n, at))
      r.setTargetAtTime(rate, at, SETTLE)
      Object.assign(n, { since: at, rateFrom: rate, rateTo: rate, bendEnd: at })
    },
    disconnect(at) {
      // never later than a stop already set; with no time, now
      for (const n of live) stopSource(n, Math.min(n.stopAt, at ?? 0))
      if (at === undefined) {
        live = []
        last = null
        chain.level.disconnect()
      }
    },
  }
}
