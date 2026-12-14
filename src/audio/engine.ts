import * as Tone from 'tone'
import { DEFAULT_TEMPO, clampTempo } from '../model/song'
import { isAccent } from './metronome'

export interface AudioEngine {
  /** Unlocks audio, starts from bar 1. No-op if already playing. */
  play(): Promise<void>
  /** Stops and rewinds to bar 1. */
  stop(): void
  /** Clamped; applied live. */
  setTempo(bpm: number): void
  isPlaying(): boolean
}

export function createToneEngine(): AudioEngine {
  const transport = Tone.getTransport()
  transport.bpm.value = DEFAULT_TEMPO

  const click = new Tone.Synth({
    oscillator: { type: 'square' },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
  }).toDestination()

  let beat = 0
  let playing = false

  // Scheduled once for the engine's lifetime, so play/stop never stacks clicks.
  transport.scheduleRepeat(
    (time) => {
      const accent = isAccent(beat++)
      click.triggerAttackRelease(accent ? 'C6' : 'C5', '32n', time, accent ? 0.9 : 0.4)
    },
    '4n',
    0,
  )

  return {
    async play() {
      if (playing) return
      playing = true
      await Tone.start()
      if (!playing) return // stopped while audio was unlocking
      beat = 0
      transport.position = 0
      transport.start()
    },
    stop() {
      playing = false
      transport.stop()
      transport.position = 0
      beat = 0
    },
    setTempo(bpm) {
      transport.bpm.value = clampTempo(bpm)
    },
    isPlaying: () => playing,
  }
}
