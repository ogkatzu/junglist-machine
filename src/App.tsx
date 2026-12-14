import { useEffect, useState } from 'react'
import { createToneEngine, type AudioEngine } from './audio/engine'
import { BreakLoadError, analyseBreak, breakNameFromFile, decodeBreakFile } from './audio/load'
import type { BreakInfo } from './model/breakInfo'
import { useSong } from './state/useSong'
import { Cartridge } from './ui/panel/Cartridge'
import { Chassis } from './ui/panel/Chassis'
import { EmptyWindow } from './ui/panel/EmptyWindow'
import { Header } from './ui/panel/Header'
import { TransportBar } from './ui/TransportBar'

const breakKey = (b: BreakInfo) => `${b.name}|${b.durationSec}`

function App() {
  const { song, dispatch } = useSong()
  const [engine] = useState<AudioEngine>(createToneEngine)
  // decoded audio per break, so undoing a load or an eject finds the right sound again
  const [buffers, setBuffers] = useState<ReadonlyMap<string, AudioBuffer>>(() => new Map())
  const [error, setError] = useState<string | null>(null)

  const buffer = song.break ? (buffers.get(breakKey(song.break)) ?? null) : null

  useEffect(() => engine.setTempo(song.tempo), [engine, song.tempo])
  useEffect(() => engine.setSong(song), [engine, song])
  useEffect(() => engine.setBreak(buffer), [engine, buffer])

  async function loadFile(file: File) {
    try {
      const decoded = await decodeBreakFile(file, (bytes) => engine.decode(bytes))
      const { info, slices } = await analyseBreak(decoded, breakNameFromFile(file.name))
      setBuffers((m) => new Map(m).set(breakKey(info), decoded))
      setError(null)
      dispatch({ type: 'loadBreak', info, slices })
    } catch (e) {
      setError(e instanceof BreakLoadError ? e.message : 'Something went wrong loading that file. Try another one.')
    }
  }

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
            {song.break ? (
              <div className="bezel">
                {error && (
                  <p role="alert" className="loaderr">
                    {error}
                  </p>
                )}
                <div className="screen" />
              </div>
            ) : (
              <EmptyWindow error={error} onLoadFile={(f) => void loadFile(f)} />
            )}
          </div>
          <div className="slice plate" />
        </section>
        <TransportBar engine={engine} tempo={song.tempo} onTempoChange={(bpm) => dispatch({ type: 'setTempo', bpm })} />
      </Chassis>
    </div>
  )
}

export default App
