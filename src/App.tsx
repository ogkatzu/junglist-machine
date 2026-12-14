import { useEffect, useState } from 'react'
import { createToneEngine, type AudioEngine } from './audio/engine'
import { createSong, setTempo } from './model/song'
import { TransportBar } from './ui/TransportBar'

function App() {
  const [song, setSong] = useState(createSong)
  const [engine] = useState<AudioEngine>(createToneEngine)

  useEffect(() => engine.setTempo(song.tempo), [engine, song.tempo])

  return (
    <main>
      <h1>Jungelist Machine</h1>
      <TransportBar
        engine={engine}
        tempo={song.tempo}
        onTempoChange={(bpm) => setSong((s) => setTempo(s, bpm))}
      />
    </main>
  )
}

export default App
