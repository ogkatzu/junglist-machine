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

  // Created on first Play, so an engine that is never played (e.g. the
  // throwaway one React StrictMode builds in dev) touches no audio at all.
  let click: Tone.Synth | null = null
  let scheduleId: number | null = null
  let beat = 0
  let playing = false

  function scheduleClick() {
    click ??= new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    }).toDestination()
    const synth = click
    beat = 0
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
      await Tone.start()
      if (!playing) return // stopped while audio was unlocking
      transport.position = 0
      scheduleClick()
      transport.start()
    },
    stop() {
      playing = false
      transport.stop()
      transport.position = 0
      if (scheduleId !== null) transport.clear(scheduleId)
      scheduleId = null
    },
    setTempo(bpm) {
      transport.bpm.value = clampTempo(bpm)
    },
    isPlaying: () => playing,
  }
}
