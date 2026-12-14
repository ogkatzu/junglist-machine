import { useEffect, useMemo, useState } from 'react'
import { createToneEngine, type AudioEngine } from './audio/engine'
import { detectOnsets } from './audio/analysis/onsets'
import { BreakLoadError, analyseBreak, breakNameFromFile, decodeBreakFile, kindsFor, mono } from './audio/load'
import { chopEqual, slicesFromOnsets, type BreakInfo, type ChopMode } from './model/breakInfo'
import { emptyStep } from './model/pattern'
import { useSong } from './state/useSong'
import { Cartridge } from './ui/panel/Cartridge'
import { Chassis } from './ui/panel/Chassis'
import { EmptyWindow } from './ui/panel/EmptyWindow'
import { Header } from './ui/panel/Header'
import { WaveWindow } from './ui/panel/Waveform'
import { PictoDefs } from './ui/panel/Picto'
import { SlicePanel } from './ui/panel/SlicePanel'
import { TransportBar } from './ui/TransportBar'

const breakKey = (b: BreakInfo) => `${b.name}|${b.durationSec}`

function App() {
  const { song, dispatch } = useSong()
  const [engine] = useState<AudioEngine>(createToneEngine)
  // decoded audio per break, so undoing a load or an eject finds the right sound again
  const [buffers, setBuffers] = useState<ReadonlyMap<string, AudioBuffer>>(() => new Map())
  const [error, setError] = useState<string | null>(null)
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null)
  const [selectedStep, setSelectedStep] = useState<number | null>(null)

  const buffer = song.break ? (buffers.get(breakKey(song.break)) ?? null) : null

  const samples = useMemo(() => (buffer ? mono(buffer) : null), [buffer])

  useEffect(() => engine.setTempo(song.tempo), [engine, song.tempo])
  useEffect(() => engine.setSong(song), [engine, song])
  useEffect(() => engine.setBreak(buffer), [engine, buffer])

  async function loadFile(file: File) {
    try {
      const decoded = await decodeBreakFile(file, (bytes) => engine.decode(bytes))
      const { info, slices } = await analyseBreak(decoded, breakNameFromFile(file.name))
      setBuffers((m) => new Map(m).set(breakKey(info), decoded))
      setError(null)
      setSelectedSlice(null)
      setSelectedStep(null)
      dispatch({ type: 'loadBreak', info, slices })
    } catch (e) {
      setError(e instanceof BreakLoadError ? e.message : 'Something went wrong loading that file. Try another one.')
    }
  }

  function chop(mode: ChopMode) {
    if (!buffer || !samples || !song.break) return
    const spans =
      mode === 'hits'
        ? slicesFromOnsets(detectOnsets(samples, buffer.sampleRate), song.break.durationSec)
        : chopEqual(song.break.durationSec, mode)
    setSelectedSlice(null)
    dispatch({ type: 'setChop', chop: mode, slices: kindsFor(spans, samples, buffer.sampleRate) })
  }

  function pickSlice(i: number) {
    setSelectedSlice(i)
    const slice = song.slices[i]
    if (slice) void engine.audition({ ...emptyStep(), slice: i }, slice)
  }

  const pattern = song.patterns[song.current]
  const step = selectedStep !== null && selectedStep < pattern.steps.length ? pattern.steps[selectedStep] : null
  const stepSlice = step && step.slice !== null ? (song.slices[step.slice] ?? null) : null

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer?.files?.[0]
        if (f) void loadFile(f)
      }}
    >
      <PictoDefs />
      <Chassis>
        <Header projectName={song.name} />
        <section className="rowA">
          <Cartridge
            breakName={song.break?.name ?? null}
            onLoadFile={(f) => void loadFile(f)}
            onEject={() => dispatch({ type: 'ejectBreak' })}
          />
          <div className="window plate">
            <div className="strip">BREAK · WAVEFORM</div>
            {song.break && buffer ? (
              <>
                {error && (
                  <p role="alert" className="loaderr">
                    {error}
                  </p>
                )}
                <WaveWindow
                  buffer={buffer}
                  info={song.break}
                  slices={song.slices}
                  chop={song.chop}
                  selectedSlice={selectedSlice}
                  playheadSec={null}
                  onPickSlice={pickSlice}
                  onMoveMarker={(boundary, time) => dispatch({ type: 'moveMarker', boundary, time })}
                  onChop={chop}
                  onSetBreakBars={(bars) => dispatch({ type: 'setBreakBars', bars })}
                />
              </>
            ) : (
              <EmptyWindow error={error} onLoadFile={(f) => void loadFile(f)} />
            )}
          </div>
          <SlicePanel
            step={step}
            stepIndex={step ? selectedStep : null}
            slice={stepSlice}
            sliceIndex={stepSlice ? step!.slice : null}
            onPatch={(patch) => selectedStep !== null && dispatch({ type: 'setStep', index: selectedStep, patch })}
            onHear={() => step && stepSlice && void engine.audition(step, stepSlice)}
            onReset={() => {
              if (selectedStep === null) return
              const { pitch, volume, length, reverse } = emptyStep()
              dispatch({ type: 'setStep', index: selectedStep, patch: { pitch, volume, length, reverse } })
            }}
          />
        </section>
        <TransportBar engine={engine} tempo={song.tempo} onTempoChange={(bpm) => dispatch({ type: 'setTempo', bpm })} />
      </Chassis>
    </div>
  )
}

export default App
