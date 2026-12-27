import type { BassSound } from '../model/bass'
import type { BassEvent } from './planner'

/**
 * The bass voice, drawn with plain Web Audio nodes on any BaseAudioContext, so live playback
 * (Tone's raw context) and export (OfflineAudioContext) build the identical sound.
 *
 *   808 sub: sine ─ amp (notes, TAIL) ─ drive (GRIT) ─ saturation curve ─ make-up ─ lane level ─ out
 *
 * Picked by ear in the sound lab (2026-12-21): a saturated sine with a 0.25 s tail and a 0.12 s glide.
 * GRIT moves a gain in front of one fixed curve, so it changes smoothly while a note sounds.
 */

const ATTACK = 0.005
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

export interface BassVoice {
  /** plays one event; its time and end are seconds after `offset` on the context's clock */
  play(e: BassEvent, offset: number): void
  /** fades out whatever is sounding from `at` */
  stopAll(at: number): void
  /** moves to a new sound and lane level from `at`, smoothly, without cutting a held note */
  update(sound: BassSound, gain: number, at: number): void
  /** stops the oscillator at `at` (now when left out) and lets the voice go */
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

export function createBassVoice(ctx: BaseAudioContext, out: AudioNode, sound: BassSound, gain: number): BassVoice {
  const sub = ctx.createOscillator()
  sub.type = 'sine'
  const amp = ctx.createGain()
  amp.gain.value = 0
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

  sub.connect(amp)
  amp.connect(pre)
  pre.connect(shaper)
  shaper.connect(post)
  post.connect(level)
  level.connect(out)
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
      const d = driveGains(next.grit)
      pre.gain.setTargetAtTime(d.pre, at, SETTLE)
      post.gain.setTargetAtTime(d.post, at, SETTLE)
      level.gain.setTargetAtTime(nextGain * LEVEL, at, SETTLE)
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
      if (at === undefined) level.disconnect()
    },
  }
}
