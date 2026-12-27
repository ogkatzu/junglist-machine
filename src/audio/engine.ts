import * as Tone from 'tone'
import type { Slice } from '../model/breakInfo'
import { firstBar, nextBar } from '../model/arrangement'
import { STEPS_PER_BAR, type Step } from '../model/pattern'
import { DEFAULT_TEMPO, clampTempo, type Song } from '../model/song'
import { planHit, rollHits, stepDuration, swingDelay, type Hit } from './hits'
import { isAccent } from './metronome'
import { bassAtSongStep, bassAtStep, laneGain, songStep, stepSound, type BassEvent } from './planner'
import { createBassVoice, type BassSample, type BassVoice } from './bassVoice'
import { SUB_808, rowToMidi, voiceSound, type BassSound } from '../model/bass'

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
  /** The latest song; read on every step, so edits (bass sound and lane mix too) are heard on the next 16th. */
  setSong(song: Song): void
  /** Plays one hit right now (unlocks audio first). */
  audition(step: Step, slice: Slice): Promise<void>
  /** Plays a note-screen row's note for one beat in the current bass sound (unlocks audio first). */
  auditionBass(row: number): Promise<void>
  /**
   * Called with the index of each step as it sounds (in song mode, the 16th of the whole song), and null on stop.
   * In pattern mode the second argument is the bass pattern's step. Returns unsubscribe.
   */
  onStep(cb: (index: number | null, bassIndex: number | null) => void): () => void
  /** Decodes an audio file's bytes with the app's audio context. */
  decode(bytes: ArrayBuffer): Promise<AudioBuffer>
  /** pattern: START loops the current pattern. song: START plays the arrangement. Takes effect at the next play(). */
  setMode(mode: 'pattern' | 'song'): void
  /** Called once when song mode reaches the end of the arrangement. Returns unsubscribe. */
  onEnd(cb: () => void): () => void
  /** the decoded sample for the song's current bass sound, or null (808 SUB, or not available yet) */
  setBassSample(sample: BassSample | null): void
  /**
   * Starts (true) or stops (false) TUNE for the current sample: hums on A1 (gain 0.25) and A2 (gain 0.08)
   * + the sample looped at the speed for MIDI 33. Stops the song first. Does nothing for 808 SUB.
   */
  tune(on: boolean): Promise<void>
}

/** TUNE's reference hums: A1 and A2 (A2 so it is heard on small speakers) */
const HUMS: [freq: number, level: number][] = [[55, 0.25], [110, 0.08]]
/** the note TUNE plays the sample as: A1 */
const TUNE_MIDI = 33
/** TUNE holds its note this long (seconds); it is stopped long before */
const TUNE_HOLD = 3600

/** A copy of the break played backwards. Built by hand: Tone's own reverse flips the audio in place. */
const hasBassNotes = (s: Song | null) => !!s && Object.values(s.bass.patterns).some((p) => p.notes.length > 0)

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
  const listeners = new Set<(index: number | null, bassIndex: number | null) => void>()
  const endListeners = new Set<() => void>()
  // the mode in use, and the one the next START will use
  let playMode: 'pattern' | 'song' = 'pattern'
  let nextMode: 'pattern' | 'song' = 'pattern'
  // song mode ran out: nothing more plays until the next START
  let ended = false
  // the bar song mode is playing
  let songBar: number | null = null
  const emit = (index: number | null, bassIndex: number | null = null) => listeners.forEach((cb) => cb(index, bassIndex))

  // the bass: one voice on Tone's own audio context, built on first use; new fader values, lane level
  // or tuning move it smoothly, so a held note carries on; another sample, or 808 <-> sample, builds a new one
  let bassOut: GainNode | null = null
  let bass: { voice: BassVoice; soundId: string; key: string } | null = null
  /** the decoded sample of the song's bass sound, once it is available */
  let bassSample: BassSample | null = null
  const bassKey = (sound: BassSound, gain: number, sample: BassSample | null) =>
    JSON.stringify([sound, gain, sample?.home, sample?.fine])

  /** What the bass plays: the song's sound with its sample, or 808 SUB while the sample isn't available. */
  function effectiveBass(s: Song): { sound: BassSound; sample: BassSample | null } {
    const sound = voiceSound(s.bass.sound, bassSample !== null && bassSample.id === s.bass.sound.id)
    return { sound, sample: sound.id === SUB_808 ? null : bassSample }
  }

  /** the raw audio context and the bass output on it, made on first use */
  function bassContext(): { ctx: BaseAudioContext; out: GainNode } {
    const ctx = Tone.getContext().rawContext as BaseAudioContext
    if (!bassOut) {
      bassOut = ctx.createGain()
      Tone.connect(bassOut, Tone.getDestination())
    }
    return { ctx, out: bassOut }
  }

  /** Fades a bass voice out at `at`, stops it on the audio clock once the fade is done, and lets it go. */
  function retireVoice(old: BassVoice, at: number) {
    old.stopAll(at)
    old.disconnect(at + 0.02)
    // unplug the nodes once they have long gone quiet
    setTimeout(() => old.disconnect(), 1000)
  }

  function retireBass(at: number) {
    if (!bass) return
    retireVoice(bass.voice, at)
    bass = null
  }

  /** The bass voice, set to this sound and level from `at`. */
  function bassVoice(s: Song, gain: number, at: number): BassVoice {
    const { sound, sample } = effectiveBass(s)
    const key = bassKey(sound, gain, sample)
    if (bass && bass.soundId !== sound.id) retireBass(at)
    if (bass) {
      if (bass.key !== key) {
        bass.voice.update(sound, gain, at, sample)
        bass.key = key
      }
      return bass.voice
    }
    const { ctx, out } = bassContext()
    bass = { voice: createBassVoice(ctx, out, sound, gain, sample), soundId: sound.id, key }
    return bass.voice
  }

  // TUNE: the sample looped as an A1 through its own FILTER and GRIT, against two hums
  let tuning: { id: string; voice: BassVoice; hums: { osc: OscillatorNode; gain: GainNode; level: number }[] } | null = null
  /** bumped by every tune, play and audition, so a TUNE overtaken while audio unlocks gives up */
  let tuneGeneration = 0
  /** TUNE always loops, whatever the sound's ONCE / LOOP */
  const tuneSound = (s: Song): BassSound => ({ ...effectiveBass(s).sound, loop: true })

  function stopTune(at: number) {
    if (!tuning) return
    const { voice, hums } = tuning
    tuning = null
    retireVoice(voice, at)
    for (const h of hums) {
      h.gain.gain.cancelScheduledValues(at)
      h.gain.gain.setValueAtTime(h.level, at)
      h.gain.gain.linearRampToValueAtTime(0, at + 0.01)
      h.osc.stop(at + 0.02)
    }
    setTimeout(() => hums.forEach((h) => h.gain.disconnect()), 1000)
  }

  function cancelTune() {
    tuneGeneration++
    if (tuning) stopTune(Tone.now())
  }

  /** Plays bass events that start on this 16th through the one voice. */
  function playBass(s: Song, events: BassEvent[], time: number) {
    const gain = laneGain(s, 'bass')
    // a voice already running follows MUTE, SOLO, VOLUME and the sound faders from this 16th
    if (bass) bassVoice(s, gain, time)
    if (gain === 0) return
    for (const e of events) bassVoice(s, gain, time).play(e, time)
  }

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
        if (!s || ended) return
        let pattern = s.patterns[s.current]
        let index = n % pattern.steps.length
        // what the step light shows: the pattern step, or in song mode the 16th of the whole song
        let shown = index
        // the bass loops its own pattern, at its own length
        const bassPattern = s.bass.patterns[s.bass.current]
        let bassIndex: number | null = n % (bassPattern.bars * STEPS_PER_BAR)
        let bassEvents: BassEvent[] = []
        if (playMode === 'pattern') bassEvents = bassAtStep(s, bassPattern, bassIndex)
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
          bassIndex = null
          playBass(s, bassAtSongStep(s, tick.bar, tick.step), time)
          const slot = songStep(s, tick.bar, tick.step)
          if (!slot) {
            Tone.getDraw().schedule(() => emit(shown), time + swingDelay(tick.step, s.tempo, s.swing))
            return
          }
          pattern = slot.pattern
          index = slot.index
        }
        if (playMode === 'pattern') playBass(s, bassEvents, time)
        const plan = stepSound(s, pattern, index)
        const at = time + plan.swing
        const lit = bassIndex
        Tone.getDraw().schedule(() => emit(shown, lit), at)
        const gain = laneGain(s, 'break')
        if (!s.break || !forward || gain === 0) return
        for (const r of plan.hits) {
          choke(at + r.delay)
          voice = sound({ ...r.hit, gain: r.hit.gain * gain }, at + r.delay)
        }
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

  function stopPlayback() {
    playing = false
    generation++
    transport.stop()
    transport.position = 0
    const wasGroove = mode === 'groove'
    clearSchedule()
    if (live.size) silenceAll(Tone.now())
    retireBass(Tone.now())
    if (wasGroove) Tone.getDraw().cancel(0)
    emit(null)
  }

  return {
    async play() {
      cancelTune()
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
      if (forward || hasBassNotes(song)) scheduleGroove()
      else scheduleClick()
      transport.start()
    },
    stop: stopPlayback,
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
      } else if (!forward && mode === 'groove' && !hasBassNotes(song)) {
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
      // TUNE follows the sound's FILTER and GRIT, and stops when another sound is picked
      if (tuning && tuning.id !== next.bass.sound.id) cancelTune()
      else if (tuning) tuning.voice.update(tuneSound(next), next.mix.bass.volume, Tone.now(), bassSample)
      // a bassline written while the click plays (no break): swap to the groove from bar 1
      if (playing && mode === 'click' && hasBassNotes(next)) {
        transport.stop()
        clearSchedule()
        click?.dispose()
        click = null
        transport.position = 0
        scheduleGroove()
        transport.start()
      }
    },
    async audition(step, slice) {
      await Tone.start()
      const s = song
      if (!s || !s.break || !forward) return
      const hit = planHit(step, slice, s.break.durationSec, s.tempo, s.break.originalTempo)
      if (!hit) return
      playRoll(hit, Tone.now(), stepDuration(s.tempo), step.roll)
    },
    async auditionBass(row) {
      cancelTune()
      await Tone.start()
      const s = song
      if (!s) return
      // a note you just placed is heard even with the lane muted
      const e: BassEvent = {
        time: 0,
        end: stepDuration(s.tempo) * 4,
        midi: rowToMidi(s.key, row),
        slideFrom: null,
      }
      const now = Tone.now()
      bassVoice(s, s.mix.bass.volume, now).play(e, now)
    },
    decode(bytes) {
      return Tone.getContext().decodeAudioData(bytes)
    },
    setMode(mode) {
      nextMode = mode
    },
    setBassSample(next) {
      bassSample = next
      // the next 16th (or HEAR) rebuilds or retunes the bass voice; TUNE moves at once
      if (!tuning) return
      if (!next || next.id !== tuning.id) cancelTune()
      else if (song) tuning.voice.update(tuneSound(song), song.mix.bass.volume, Tone.now(), next)
    },
    async tune(on) {
      if (!on) {
        cancelTune()
        return
      }
      const mine = ++tuneGeneration
      if (tuning) return
      await Tone.start()
      if (mine !== tuneGeneration || tuning) return // stopped, or tuned again, while audio was unlocking
      const s = song
      const sample = bassSample
      if (!s || !sample || sample.id !== s.bass.sound.id) return // 808 SUB is always in tune
      if (playing) stopPlayback()
      const { ctx, out } = bassContext()
      const at = Tone.now()
      const voice = createBassVoice(ctx, out, tuneSound(s), s.mix.bass.volume, sample)
      voice.play({ time: 0, end: TUNE_HOLD, midi: TUNE_MIDI, slideFrom: null }, at)
      const hums = HUMS.map(([freq, level]) => {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.value = freq
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(level, at + 0.01)
        osc.connect(gain)
        gain.connect(out)
        osc.start(at)
        return { osc, gain, level }
      })
      tuning = { id: sample.id, voice, hums }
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
