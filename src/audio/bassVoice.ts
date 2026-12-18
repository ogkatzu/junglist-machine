import type { BassSound } from '../model/bass'
import type { BassEvent } from './planner'

/**
 * The bass voice, drawn with plain Web Audio nodes on any BaseAudioContext, so live playback
 * (Tone's raw context) and export (OfflineAudioContext) build the identical sound.
 *
 *   sub: sine at the note ──────────────────────────────┐
 *   reese: two saws an octave up, slightly apart, drifting   ├─ MIX ─ amp ─ lane level ─ out
 *          → two 12 dB low-passes (TONE) ───────────────┘
 */

const CUTOFF_LO = 150
const CUTOFF_HI = 2000
const ATTACK = 0.005
const RELEASE = 0.03
const SHORT_RELEASE = 0.012
const SHORT_HOLD = 0.12
/** a retriggered note dips to silence this fast before its attack, so nothing clicks */
const DIP = 0.003
const DETUNE_CENTS = 8
/** the reese's slow movement */
const DRIFT_HZ = 0.25
const DRIFT_CENTS = 4
/** headroom against the break: a full sine sits loud */
const LEVEL = 0.7

export function toneToCutoff(tone: number): number {
  return CUTOFF_LO * (CUTOFF_HI / CUTOFF_LO) ** Math.min(1, Math.max(0, tone))
}

export function glideSeconds(glide: number): number {
  return 0.02 + 0.23 * Math.min(1, Math.max(0, glide))
}

export function mixGains(mix: number): { sub: number; reese: number } {
  const m = Math.min(1, Math.max(0, mix)) * (Math.PI / 2)
  return { sub: Math.cos(m), reese: Math.sin(m) }
}

const mtof = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export interface BassVoice {
  /** plays one event; its time and end are seconds after `offset` on the context's clock */
  play(e: BassEvent, offset: number): void
  /** fades out whatever is sounding from `at` */
  stopAll(at: number): void
  /** moves to a new sound and lane level from `at`, smoothly, without cutting a held note */
  update(sound: BassSound, gain: number, at: number): void
  /** stops the oscillators at `at` (now when left out) and lets the voice go */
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
  const sawA = ctx.createOscillator()
  const sawB = ctx.createOscillator()
  sawA.type = 'sawtooth'
  sawB.type = 'sawtooth'
  sawA.detune.value = -DETUNE_CENTS
  sawB.detune.value = DETUNE_CENTS
  const drift = ctx.createOscillator()
  drift.type = 'sine'
  drift.frequency.value = DRIFT_HZ
  const driftDepth = ctx.createGain()
  driftDepth.gain.value = DRIFT_CENTS
  drift.connect(driftDepth)
  driftDepth.connect(sawA.detune)

  const lp1 = ctx.createBiquadFilter()
  const lp2 = ctx.createBiquadFilter()
  for (const f of [lp1, lp2]) {
    f.type = 'lowpass'
    f.frequency.value = toneToCutoff(sound.tone)
  }
  lp1.Q.value = 2
  lp2.Q.value = 0.707

  const { sub: subLevel, reese: reeseLevel } = mixGains(sound.mix)
  const subGain = ctx.createGain()
  subGain.gain.value = subLevel
  const reeseGain = ctx.createGain()
  // two saws sum hot: halve them
  reeseGain.gain.value = reeseLevel * 0.5
  const amp = ctx.createGain()
  amp.gain.value = 0
  const level = ctx.createGain()
  level.gain.value = gain * LEVEL

  sub.connect(subGain)
  sawA.connect(lp1)
  sawB.connect(lp1)
  lp1.connect(lp2)
  lp2.connect(reeseGain)
  subGain.connect(amp)
  reeseGain.connect(amp)
  amp.connect(level)
  level.connect(out)

  const oscs = [sub, sawA, sawB, drift]
  for (const o of oscs) o.start(0)

  let glide = glideSeconds(sound.glide)
  /** the last note's pitch, when its release starts, when it is silent */
  let last = { freq: 0, relStart: -Infinity, relEnd: -Infinity, rel: RELEASE }
  const ampAt = (t: number) => {
    if (t <= last.relStart) return 1
    if (t >= last.relEnd) return 0
    return 1 - (t - last.relStart) / last.rel
  }
  const setPitch = (freq: number, t: number) => {
    sub.frequency.setValueAtTime(freq, t)
    sawA.frequency.setValueAtTime(freq * 2, t)
    sawB.frequency.setValueAtTime(freq * 2, t)
  }

  return {
    play(e, offset) {
      const start = offset + e.time
      const end = Math.max(start + ATTACK + DIP, offset + e.end)
      const freq = mtof(e.midi)
      const g = amp.gain as Param
      const sliding = e.slideFrom !== null && last.freq > 0 && start <= last.relEnd
      if (sliding) {
        for (const [p, mult] of [[sub.frequency, 1], [sawA.frequency, 2], [sawB.frequency, 2]] as const) {
          hold(p as Param, start, last.freq * mult)
          p.exponentialRampToValueAtTime(freq * mult, start + glide)
        }
        hold(g, start, ampAt(start))
        g.linearRampToValueAtTime(1, start + ATTACK)
      } else {
        hold(g, start, ampAt(start))
        g.linearRampToValueAtTime(0, start + DIP)
        // freeze the pitch where it is (a slide before may still be bending), never drop its bend
        for (const [p, mult] of [[sub.frequency, 1], [sawA.frequency, 2], [sawB.frequency, 2]] as const) hold(p as Param, start, last.freq * mult)
        setPitch(freq, start + DIP)
        g.linearRampToValueAtTime(1, start + DIP + ATTACK)
      }
      const rel = e.short ? SHORT_RELEASE : RELEASE
      const relStart = e.short ? Math.min(end, start + SHORT_HOLD) : end
      g.setValueAtTime(1, relStart)
      g.linearRampToValueAtTime(0, relStart + rel)
      last = { freq, relStart, relEnd: relStart + rel, rel }
    },
    stopAll(at) {
      const g = amp.gain as Param
      hold(g, at, ampAt(at))
      g.linearRampToValueAtTime(0, at + 0.01)
      last = { ...last, relStart: Math.min(last.relStart, at), relEnd: Math.min(last.relEnd, at + 0.01) }
    },
    update(next, nextGain, at) {
      const cutoff = toneToCutoff(next.tone)
      lp1.frequency.setTargetAtTime(cutoff, at, SETTLE)
      lp2.frequency.setTargetAtTime(cutoff, at, SETTLE)
      const m = mixGains(next.mix)
      subGain.gain.setTargetAtTime(m.sub, at, SETTLE)
      reeseGain.gain.setTargetAtTime(m.reese * 0.5, at, SETTLE)
      level.gain.setTargetAtTime(nextGain * LEVEL, at, SETTLE)
      glide = glideSeconds(next.glide)
    },
    disconnect(at) {
      for (const o of oscs) {
        try {
          if (at === undefined) o.stop()
          else o.stop(at)
        } catch {
          /* already stopped */
        }
      }
      if (at === undefined) level.disconnect()
    },
  }
}
