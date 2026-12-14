import { useEffect, useEffectEvent, useState } from 'react'
import type { AudioEngine } from '../audio/engine'
import { clampTempo } from '../model/song'

interface Props {
  engine: AudioEngine
  tempo: number
  /** Receives clamped values only. */
  onTempoChange(bpm: number): void
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

export function TransportBar({ engine, tempo, onTempoChange }: Props) {
  const [playing, setPlaying] = useState(false)
  const [tempoText, setTempoText] = useState(String(tempo))
  const [shownTempo, setShownTempo] = useState(tempo)
  if (tempo !== shownTempo) {
    // tempo changed from outside (e.g. a loaded project): show it
    setShownTempo(tempo)
    setTempoText(String(tempo))
  }

  function toggle() {
    if (playing) {
      engine.stop()
      setPlaying(false)
    } else {
      setPlaying(true)
      engine.play().catch(() => setPlaying(false)) // audio refused to start
    }
  }
  const onSpace = useEffectEvent(toggle)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (isTypingTarget(e.target)) return
      e.preventDefault() // also stops a focused button from "clicking" on Space
      if (e.repeat) return // holding Space down is one press
      onSpace()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function commitTempo() {
    const parsed = tempoText.trim() === '' ? NaN : Number(tempoText)
    if (!Number.isFinite(parsed)) {
      setTempoText(String(tempo))
      return
    }
    const bpm = clampTempo(parsed)
    setTempoText(String(bpm))
    onTempoChange(bpm)
  }

  return (
    <div className="transport">
      <button type="button" onClick={toggle}>
        {playing ? 'Stop' : 'Play'}
      </button>
      <label>
        <span>Tempo</span>
        <input
          type="number"
          aria-label="Tempo"
          min={150}
          max={185}
          value={tempoText}
          onChange={(e) => setTempoText(e.target.value)}
          onBlur={commitTempo}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitTempo()
          }}
        />
        <span>BPM</span>
      </label>
    </div>
  )
}
