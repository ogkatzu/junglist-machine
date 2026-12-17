import { useEffect, useMemo, useState } from 'react'
import { detectOnsets } from './audio/analysis/onsets'
import { createToneEngine, type AudioEngine } from './audio/engine'
import { BreakLoadError, analyseBreak, breakNameFromFile, decodeBreakBytes, decodeBreakFile, kindsFor, mono } from './audio/load'
import { audioId } from './model/sanitize'
import { chopEqual, slicesFromOnsets, type BreakInfo, type ChopMode } from './model/breakInfo'
import { STEPS_PER_BAR, emptyStep } from './model/pattern'
import { type Song } from './model/song'
import { useAutosave } from './state/useAutosave'
import { useSong } from './state/useSong'
import { idbStore } from './storage/idb'
import { newProjectId, type ProjectStore } from './storage/store'
import { Cartridge } from './ui/panel/Cartridge'
import { Chassis } from './ui/panel/Chassis'
import { EmptyWindow } from './ui/panel/EmptyWindow'
import { Header } from './ui/panel/Header'
import { PictoDefs } from './ui/panel/Picto'
import { GroovePanel } from './ui/panel/GroovePanel'
import { SlicePanel } from './ui/panel/SlicePanel'
import { StepSection } from './ui/panel/StepSection'
import { TransportRow } from './ui/panel/TransportRow'
import { useKeyboard } from './ui/panel/useKeyboard'
import { WaveWindow } from './ui/panel/Waveform'

const breakKey = (b: BreakInfo) => b.id ?? `${b.name}|${b.durationSec}`
const ERROR_SHOWN_MS = 8000

/** Fits the 1440×900 panel into smaller windows. */
function usePanelZoom(): number {
  const fit = () => Math.min(1, window.innerWidth / 1440, window.innerHeight / 900)
  const [zoom, setZoom] = useState(fit)
  useEffect(() => {
    const onResize = () => setZoom(fit())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return zoom
}

function App({ store: storeSource }: { store?: Promise<ProjectStore> } = {}) {
  const { song, dispatch, canUndo, canRedo } = useSong()
  const [engine] = useState<AudioEngine>(createToneEngine)
  // a browser that refuses storage gives null, and the app works without saving
  const [source] = useState(() => (storeSource ?? idbStore()).catch(() => null))
  // undefined while opening; null when the browser refuses storage
  const [store, setStore] = useState<ProjectStore | null | undefined>(undefined)
  const [projectId, setProjectId] = useState<string | null>(null)
  const { status: saveStatus, markSaved } = useAutosave(store, projectId, song)
  // decoded audio per break, so undoing a load or an eject finds the right sound again
  const [buffers, setBuffers] = useState<ReadonlyMap<string, AudioBuffer>>(() => new Map())
  const [error, setError] = useState<string | null>(null)
  const [pickedSlice, setPickedSlice] = useState<number | null>(null)
  const [selectedStep, setSelectedStep] = useState<number | null>(null)
  const [viewBar, setViewBar] = useState(0)
  // while playing, the steps follow the playhead until you pick a bar or a step yourself
  const [follow, setFollow] = useState(true)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playingStep, setPlayingStep] = useState<number | null>(null)
  const zoom = usePanelZoom()

  const buffer = song.break ? (buffers.get(breakKey(song.break)) ?? null) : null
  const samples = useMemo(() => (buffer ? mono(buffer) : null), [buffer])
  // a slice picked before an undo or a re-chop may be gone
  const picked = pickedSlice !== null && pickedSlice < song.slices.length ? pickedSlice : null
  const pattern = song.patterns[song.current]
  const selected = selectedStep !== null && selectedStep < pattern.steps.length ? selectedStep : null
  const step = selected !== null ? pattern.steps[selected] : null
  const stepSlice = step && step.slice !== null ? (song.slices[step.slice] ?? null) : null
  const shownBar = Math.min(
    follow && playingStep !== null ? Math.floor(playingStep / STEPS_PER_BAR) : viewBar,
    pattern.bars - 1,
  )
  const playingSlice = playingStep !== null ? pattern.steps[playingStep]?.slice : null

  useEffect(() => engine.setTempo(song.tempo), [engine, song.tempo])
  useEffect(() => engine.setSong(song), [engine, song])
  useEffect(() => engine.setBreak(buffer), [engine, buffer])
  useEffect(() => engine.onStep(setPlayingStep), [engine])
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), ERROR_SHOWN_MS)
    return () => clearTimeout(t)
  }, [error])

  /** Decodes a stored project's break so it plays; a missing or broken file leaves the song silent with a message. */
  async function attachAudio(s: ProjectStore, opened: Song) {
    const id = opened.break?.id
    if (!id) return
    try {
      const a = await s.getAudio(id)
      if (!a) throw new Error('missing')
      const decoded = await decodeBreakBytes(a.bytes, (b) => engine.decode(b))
      setBuffers((m) => new Map(m).set(id, decoded))
    } catch {
      setError("This project's break audio is missing. Load the break again.")
    }
  }

  /** On start: open the last project, or begin a fresh one. */
  useEffect(() => {
    let live = true
    void source.then(async (s) => {
      if (!live) return
      setStore(s)
      let id: string | null = null
      let opened: Song | null = null
      try {
        id = s ? await s.getLast() : null
        opened = s && id ? await s.load(id) : null
      } catch {
        opened = null
      }
      if (!live) return
      if (s && id && opened) {
        await attachAudio(s, opened)
        if (!live) return
        markSaved(id, opened)
        dispatch({ type: 'reset', song: opened })
        setProjectId(id)
      } else setProjectId(newProjectId())
    })
    return () => {
      live = false
    }
    // once, on start
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  async function loadFile(file: File) {
    setError(null)
    try {
      const { audio: decoded, bytes } = await decodeBreakFile(file, (b) => engine.decode(b))
      const { info, slices } = await analyseBreak(decoded, breakNameFromFile(file.name), await audioId(bytes))
      setBuffers((m) => new Map(m).set(breakKey(info), decoded))
      if (store && info.id) store.putAudio(info.id, bytes, file.type || 'audio/wav').catch(() => {})
      setError(null)
      setPickedSlice(null)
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
    setPickedSlice(null)
    dispatch({ type: 'setChop', chop: mode, slices: kindsFor(spans, samples, buffer.sampleRate, song.break.durationSec / (song.break.bars * 4)) })
  }

  /** Clicking a slice hears it, and puts it on the selected step if there is one. */
  function pickSlice(i: number) {
    const slice = song.slices[i]
    if (!slice) return
    setPickedSlice(i)
    if (selected !== null) {
      dispatch({ type: 'setStep', index: selected, patch: { slice: i } })
      void engine.audition({ ...pattern.steps[selected], slice: i, muted: false }, slice)
    } else {
      void engine.audition({ ...emptyStep(), slice: i }, slice)
    }
  }

  function showBar(b: number) {
    setFollow(false)
    setViewBar(b)
  }

  function selectStep(i: number) {
    setFollow(false)
    setSelectedStep(i)
    setViewBar(Math.floor(i / STEPS_PER_BAR))
    const st = pattern.steps[i]
    const sl = st && st.slice !== null ? song.slices[st.slice] : undefined
    if (st && sl && !isPlaying) void engine.audition({ ...st, muted: false }, sl)
  }

  function play() {
    if (isPlaying) return
    setFollow(true)
    setIsPlaying(true)
    engine.play().catch(() => setIsPlaying(false)) // audio refused to start
  }
  function stop() {
    engine.stop()
    setIsPlaying(false)
  }

  useKeyboard({
    togglePlay: () => (isPlaying ? stop() : play()),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    clearSelected: () => selected !== null && dispatch({ type: 'clearStep', index: selected }),
    muteSelected: () => step && dispatch({ type: 'setStep', index: selected!, patch: { muted: !step.muted } }),
    selectPrev: () => song.break && selectStep(((selected ?? 0) - 1 + pattern.steps.length) % pattern.steps.length),
    hearSlice: (i) => song.break && i < song.slices.length && pickSlice(i),
    selectNext: () => song.break && selectStep(selected === null ? 0 : (selected + 1) % pattern.steps.length),
  })

  return (
    <div
      className="app"
      style={{ ['--zoom' as string]: zoom }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer?.files?.[0]
        if (f) void loadFile(f)
      }}
    >
      <PictoDefs />
      <Chassis>
        <Header projectName={song.name} saveStatus={saveStatus} />
        <section className="rowA">
          <Cartridge
            breakName={song.break?.name ?? null}
            onLoadFile={(f) => void loadFile(f)}
            onEject={() => {
              setError(null)
              setSelectedStep(null)
              dispatch({ type: 'ejectBreak' })
            }}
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
                  samples={samples!}
                  info={song.break}
                  slices={song.slices}
                  chop={song.chop}
                  selectedSlice={step ? step.slice : picked}
                  playheadSec={playingSlice != null ? (song.slices[playingSlice]?.start ?? null) : null}
                  onPickSlice={pickSlice}
                  onMoveMarker={(boundary, time) => dispatch({ type: 'moveMarker', boundary, time })}
                  onChop={chop}
                  onSetBreakBars={(bars) => dispatch({ type: 'setBreakBars', bars })}
                  onSetKind={(index, kind) => dispatch({ type: 'setSliceKind', index, kind })}
                />
              </>
            ) : (
              <EmptyWindow error={error} onLoadFile={(f) => void loadFile(f)} />
            )}
          </div>
          <SlicePanel
            step={step}
            stepIndex={selected}
            slice={stepSlice}
            sliceIndex={stepSlice ? step!.slice : null}
            onPatch={(patch) => selected !== null && dispatch({ type: 'setStep', index: selected, patch })}
            onHear={() => step && stepSlice && void engine.audition({ ...step, muted: false }, stepSlice)}
            onReset={() => {
              if (selected === null) return
              const { pitch, volume, length, reverse, roll } = emptyStep()
              dispatch({ type: 'setStep', index: selected, patch: { pitch, volume, length, reverse, roll } })
            }}
          />
        </section>
        <TransportRow tempo={song.tempo} swing={song.swing} current={song.current} bars={pattern.bars} canUndo={canUndo} canRedo={canRedo} dispatch={dispatch}>
          <GroovePanel current={pattern.preset ?? null} disabled={song.break === null} onPick={(id) => dispatch({ type: 'groove', id, seed: Date.now() })} />
        </TransportRow>
        <StepSection
          pattern={pattern}
          slices={song.slices}
          selected={selected}
          playing={playingStep}
          viewBar={shownBar}
          hasBreak={song.break !== null}
          isPlaying={isPlaying}
          onSelect={selectStep}
          onViewBar={showBar}
          onPlay={play}
          onStop={stop}
        />
      </Chassis>
    </div>
  )
}

export default App
