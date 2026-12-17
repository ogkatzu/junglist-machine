import * as Tone from 'tone'
import type { Slice } from '../model/breakInfo'
import { firstBar, nextBar, slotStep } from '../model/arrangement'
import { STEPS_PER_BAR, type Step } from '../model/pattern'
import { DEFAULT_TEMPO, clampTempo, type Song } from '../model/song'
import { planHit, rollHits, stepDuration, swingDelay, type Hit } from './hits'
import { isAccent } from './metronome'

export interface AudioEngine {
  /** Unlocks audio, starts from bar 1. No-op if already playing. */
  play(): Promise<void>
  /** Stops and rewinds to bar 1. */
  stop(): void
  /** Clamped; applied live. */
  setTempo(bpm: number): void
  isPlaying(): boolean
  /** The decoded break, or null to eject. With a break, playback runs the groove instead of the click. */
  setBreak(buffer: AudioBuffer | null): void
  /** The latest song; read on every step, so edits are heard on the next 16th. */
  setSong(song: Song): void
  /** Plays one hit right now (unlocks audio first). */
  audition(step: Step, slice: Slice): Promise<void>
  /** Called with the index of each step as it sounds (in song mode, the 16th of the whole song), and null on stop. Returns unsubscribe. */
  onStep(cb: (index: number | null) => void): () => void
  /** Decodes an audio file's bytes with the app's audio context. */
  decode(bytes: ArrayBuffer): Promise<AudioBuffer>
  /** pattern: START loops the current pattern. song: START plays the arrangement. Takes effect at the next play(). */
  setMode(mode: 'pattern' | 'song'): void
  /** Called once when song mode reaches the end of the arrangement. Returns unsubscribe. */
  onEnd(cb: () => void): () => void
}

/** A copy of the break played backwards. Built by hand: Tone's own reverse flips the audio in place. */
function reversedCopy(buffer: AudioBuffer): Tone.ToneAudioBuffer {
  const channels: Float32Array[] = []
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(Float32Array.from(buffer.getChannelData(c)).reverse())
  return Tone.ToneAudioBuffer.fromArray(channels)
}

export function createToneEngine(): AudioEngine {
  const transport = Tone.getTransport()
  transport.bpm.value = DEFAULT_TEMPO

  // Created on first Play, so an engine that is never played (e.g. the
  // throwaway one React StrictMode builds in dev) touches no audio at all.
  let click: Tone.Synth | null = null
  let scheduleId: number | null = null
  let beat = 0
  let playing = false
  let mode: 'click' | 'groove' | null = null

  let song: Song | null = null
  let forward: Tone.ToneAudioBuffer | null = null
  let backward: Tone.ToneAudioBuffer | null = null
  let counter = 0
  let voice: Tone.ToneBufferSource | null = null
  /** every hit sounding or already scheduled in the lookahead, so stop can cut them all */
  const live = new Set<Tone.ToneBufferSource>()
  /** when the current voice's own LENGTH ends (audio-clock seconds) */
  let voiceEnd = 0
  /** bumped by every play and stop, so a play that was overtaken while unlocking gives up */
  let generation = 0
  const listeners = new Set<(index: number | null) => void>()
  const endListeners = new Set<() => void>()
  // the mode in use, and the one the next START will use
  let playMode: 'pattern' | 'song' = 'pattern'
  let nextMode: 'pattern' | 'song' = 'pattern'
  // song mode ran out: nothing more plays until the next START
  let ended = false
  // the bar song mode is playing
  let songBar: number | null = null
  const emit = (index: number | null) => listeners.forEach((cb) => cb(index))

  /** Starts one hit at time and returns its source. */
  function sound(hit: Hit, time: number): Tone.ToneBufferSource | null {
    const buf = hit.reverse ? backward : forward
    if (!buf) return null
    const src: Tone.ToneBufferSource = new Tone.ToneBufferSource({
      url: buf,
      playbackRate: hit.rate,
      fadeIn: 0.001,
      fadeOut: 0.004,
      onended: () => {
        live.delete(src)
        if (voice === src) voice = null
      },
    }).toDestination()
    live.add(src)
    // Tone's duration is real time; the hit's is break time, so divide by the playback speed
    src.start(time, hit.offset, hit.duration / hit.rate, hit.gain)
    voiceEnd = time + hit.duration / hit.rate
    return src
  }

  /** Cuts the sounding voice at time; a voice whose own end comes first is left to end itself. */
  function choke(time: number) {
    if (!voice) return
    // Tone's stop() cancels the earlier scheduled stop, so only call it to cut the voice shorter
    if (voiceEnd <= time) {
      voice = null
      return
    }
    try {
      voice.stop(time)
    } catch {
      // already finished
    }
    voice = null
  }

  /** Plays a step's hit, repeated across spanSec when it rolls; each repeat chokes the last. */
  function playRoll(hit: Hit, at: number, spanSec: number, roll = 1) {
    for (const r of rollHits(hit, spanSec, roll)) {
      choke(at + r.delay)
      voice = sound(r.hit, at + r.delay)
    }
  }

  /** Cuts every hit, including ones scheduled but not started yet. */
  function silenceAll(time: number) {
    for (const src of live) {
      try {
        src.stop(time)
      } catch {
        // already finished
      }
    }
    live.clear()
    voice = null
  }

  function scheduleGroove() {
    counter = 0
    ended = false
    songBar = null
    playMode = nextMode
    scheduleId = transport.scheduleRepeat(
      (time) => {
        const s = song
        const n = counter++
        if (!s || !s.break || !forward || ended) return
        let pattern = s.patterns[s.current]
        let index = n % pattern.steps.length
        // what the step light shows: the pattern step, or in song mode the 16th of the whole song
        let shown = index
        if (playMode === 'song') {
          // the playhead moves one bar at a time, reading the arrangement as it is now
          const stepInBar = n % STEPS_PER_BAR
          if (stepInBar === 0) songBar = n === 0 || songBar === null ? firstBar(s.arrangement) : nextBar(s.arrangement, songBar)
          const tick = songBar === null ? null : { bar: songBar, step: stepInBar }
          if (!tick) {
            ended = true
            Tone.getDraw().schedule(() => {
              emit(null)
              endListeners.forEach((cb) => cb())
            }, time)
            return
          }
          shown = tick.bar * STEPS_PER_BAR + tick.step
          const slot = s.arrangement.slots[tick.bar]
          if (!slot) {
            Tone.getDraw().schedule(() => emit(shown), time + swingDelay(tick.step, s.tempo, s.swing))
            return
          }
          pattern = s.patterns[slot.pattern]
          index = slotStep(slot, pattern.bars, tick.step)
        }
        const step = pattern.steps[index]
        const at = time + swingDelay(index, s.tempo, s.swing)
        Tone.getDraw().schedule(() => emit(shown), at)
        const hit = planHit(step, step.slice === null ? undefined : s.slices[step.slice], s.break.durationSec, s.tempo, s.break.originalTempo)
        if (!hit) return
        // a swung step starts late, so its roll fits in what is left of the step
        playRoll(hit, at, stepDuration(s.tempo) - (at - time), step.roll)
      },
      '16n',
      0,
    )
    mode = 'groove'
  }

  function clearSchedule() {
    if (scheduleId !== null) transport.clear(scheduleId)
    scheduleId = null
    mode = null
  }

  function scheduleClick() {
    click ??= new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    }).toDestination()
    const synth = click
    beat = 0
    mode = 'click'
    scheduleId = transport.scheduleRepeat(
      (time) => {
        const accent = isAccent(beat++)
        synth.triggerAttackRelease(accent ? 'C6' : 'C5', '32n', time, accent ? 0.9 : 0.4)
      },
      '4n',
      0,
    )
  }

  return {
    async play() {
      if (playing) return
      playing = true
      const mine = ++generation
      try {
        await Tone.start()
      } catch (e) {
        if (mine === generation) playing = false // audio refused: let the next Play try again
        throw e
      }
      if (mine !== generation || !playing) return // stopped (or replayed) while audio was unlocking
      clearSchedule()
      transport.position = 0
      if (forward) scheduleGroove()
      else scheduleClick()
      transport.start()
    },
    stop() {
      playing = false
      generation++
      transport.stop()
      transport.position = 0
      const wasGroove = mode === 'groove'
      clearSchedule()
      if (live.size) silenceAll(Tone.now())
      if (wasGroove) Tone.getDraw().cancel(0)
      emit(null)
    },
    setTempo(bpm) {
      transport.bpm.value = clampTempo(bpm)
    },
    isPlaying: () => playing,
    setBreak(buffer) {
      if (live.size) silenceAll(Tone.now())
      forward = buffer ? new Tone.ToneAudioBuffer(buffer) : null
      backward = buffer ? reversedCopy(buffer) : null
      if (!playing) return
      // either way the new mode starts from beat 1, not wherever the old one had got to
      if (forward && mode === 'click') {
        transport.stop()
        clearSchedule()
        // drop any click already scheduled in the lookahead; a new synth is made when needed
        click?.dispose()
        click = null
        transport.position = 0
        scheduleGroove()
        transport.start()
      } else if (!forward && mode === 'groove') {
        transport.stop()
        clearSchedule()
        Tone.getDraw().cancel(0)
        emit(null)
        transport.position = 0
        scheduleClick()
        transport.start()
      }
    },
    setSong(next) {
      song = next
    },
    async audition(step, slice) {
      await Tone.start()
      const s = song
      if (!s || !s.break || !forward) return
      const hit = planHit(step, slice, s.break.durationSec, s.tempo, s.break.originalTempo)
      if (!hit) return
      playRoll(hit, Tone.now(), stepDuration(s.tempo), step.roll)
    },
    decode(bytes) {
      return Tone.getContext().decodeAudioData(bytes)
    },
    setMode(mode) {
      nextMode = mode
    },
    onEnd(cb) {
      endListeners.add(cb)
      return () => {
        endListeners.delete(cb)
      }
    },
    onStep(cb) {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
  }
}
