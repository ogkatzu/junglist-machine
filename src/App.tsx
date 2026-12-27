import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { detectOnsets } from './audio/analysis/onsets'
import { createToneEngine, type AudioEngine } from './audio/engine'
import { starterUrl } from './audio/starters'
import { BreakLoadError, analyseBreak, breakNameFromFile, decodeBreakBytes, decodeBreakFile, kindsFor, mono } from './audio/load'
import { audioId } from './model/sanitize'
import { chopEqual, slicesFromOnsets, type BreakInfo, type ChopMode } from './model/breakInfo'
import { STEPS_PER_BAR, emptyStep } from './model/pattern'
import { lastPaintedBar } from './model/arrangement'
import { createSong, type Song } from './model/song'
import { addBassNote, BASS_ROWS, rowName, type Lane } from './model/bass'
import type { SongAction } from './state/songReducer'
import { BassSection } from './ui/panel/BassSection'
import { BassNotesSection } from './ui/panel/BassNotesSection'
import { LinePanel } from './ui/panel/LinePanel'
import { useAutosave } from './state/useAutosave'
import { NAME_MAX } from './state/songReducer'
import { useSong } from './state/useSong'
import { useBassSound } from './state/useBassSound'
import { ProjectsPanel } from './ui/panel/ProjectsPanel'
import { HelpPanel } from './ui/panel/HelpPanel'
import { ShowMe } from './ui/panel/ShowMe'
import { isShown, pickEntry } from './ui/help/target'
import type { HelpEntry } from './ui/help/content'
import { loadHelpPlace, saveHelpPlace, type HelpPlace } from './ui/help/place'
import { idbStore } from './storage/idb'
import { decodeProject, encodeProject, ProjectFileError } from './storage/projectFile'
import { newProjectId, type ProjectMeta, type ProjectStore, type StoredAudio } from './storage/store'
import { Cartridge } from './ui/panel/Cartridge'
import { Chassis } from './ui/panel/Chassis'
import { EmptyWindow } from './ui/panel/EmptyWindow'
import { ArrangeSection } from './ui/panel/ArrangeSection'
import { ExportSection, type LastExport } from './ui/panel/ExportSection'
import { renderWav } from './audio/render'
import { renderRange } from './model/renderRange'
import { Header, type View } from './ui/panel/Header'
import { PictoDefs } from './ui/panel/Picto'
import { GroovePanel } from './ui/panel/GroovePanel'
import { SlicePanel } from './ui/panel/SlicePanel'
import { StepSection } from './ui/panel/StepSection'
import { TransportRow } from './ui/panel/TransportRow'
import { useKeyboard } from './ui/panel/useKeyboard'
import { WaveWindow } from './ui/panel/Waveform'
import { downloadBlob, safeFileName } from './ui/download'

const breakKey = (b: BreakInfo) => b.id ?? `${b.name}|${b.durationSec}`
const SCALE_WORD = { 'natural-minor': 'MINOR', dorian: 'DORIAN', major: 'MAJOR' } as const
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
  const { status: saveStatus, markSaved, flush, cancel, fail, recover } = useAutosave(store, projectId, song)
  const [panelOpen, setPanelOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpPlace, setHelpPlace] = useState<HelpPlace>(loadHelpPlace)
  /** SHOW ME's strip: the entry, where BACK TO HELP returns to, and a count so a second SHOW ME blinks again */
  const [showing, setShowing] = useState<{ entry: HelpEntry; back: HelpPlace; n: number } | null>(null)
  // after HELP closes, focus goes back to the HELP key
  const helpWasOpen = useRef(false)
  useEffect(() => {
    if (helpWasOpen.current && !helpOpen) document.querySelector<HTMLElement>('[data-help="help"] button')?.focus()
    helpWasOpen.current = helpOpen
  }, [helpOpen])
  const [projects, setProjects] = useState<ProjectMeta[]>([])
  const [panelMsg, setPanelMsg] = useState<string | null>(null)
  // original break files by id: what EXPORT FILE writes, even when the browser refuses storage
  const audioFiles = useRef(new Map<string, StoredAudio>())
  // counts break loads, so a slow one that finishes after a newer one changes nothing
  const loadSeq = useRef(0)
  const [starterBusy, setStarterBusy] = useState(false)
  // decoded audio per break, so undoing a load or an eject finds the right sound again
  const [buffers, setBuffers] = useState<ReadonlyMap<string, AudioBuffer>>(() => new Map())
  const [error, setError] = useState<string | null>(null)
  const [pickedSlice, setPickedSlice] = useState<number | null>(null)
  const [selectedStep, setSelectedStep] = useState<number | null>(null)
  const [viewBar, setViewBar] = useState(0)
  // while playing, the steps follow the playhead until you pick a bar or a step yourself
  const [follow, setFollow] = useState(true)
  const [isPlaying, setIsPlaying] = useState(false)
  // which screen the bottom area shows; not saved, not undoable
  const [view, setView] = useState<View>('steps')
  const [arrangeHelp, setArrangeHelp] = useState<string | null>(null)
  // EXPORT: the typed file name (null: the project name), the render under way, and how the last one went
  const [exportName, setExportName] = useState<{ value: string; forName: string; forId: string | null } | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [lastExport, setLastExport] = useState<LastExport | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const rendering = useRef<AbortController | null>(null)
  const [playingStep, setPlayingStep] = useState<number | null>(null)
  // BASS: the bass pattern's playing step, the selected note and the bar in view
  const [bassStep, setBassStep] = useState<number | null>(null)
  const [bassSelected, setBassSelected] = useState<number | null>(null)
  const [bassBar, setBassBar] = useState(0)
  // ARRANGE: the lane PATTERN and BARS act on
  const [arrangeLane, setArrangeLane] = useState<Lane>('break')
  const zoom = usePanelZoom()
  const bass = useBassSound({ engine, store, project: projectId, song, dispatch, onBassScreen: view === 'bass' })
  // counts START presses, so one still waiting for its bass sample gives up after STOP or a newer START
  const playSeq = useRef(0)

  const buffer = song.break ? (buffers.get(breakKey(song.break)) ?? null) : null
  // what was typed holds until the project is renamed or another one opens
  const fileName = exportName && exportName.forName === song.name && exportName.forId === projectId ? exportName.value : song.name
  const range = renderRange(song)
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
  const bassPattern = song.bass.patterns[song.bass.current]
  const bassSel = bassSelected !== null && bassSelected < bassPattern.notes.length ? bassSelected : null
  // like the step keys: follow the playhead until you pick a bar or a note yourself
  const bassShownBar = Math.min(follow && isPlaying && bassStep !== null ? Math.floor(bassStep / STEPS_PER_BAR) : bassBar, bassPattern.bars - 1)
  const rowNames = Array.from({ length: BASS_ROWS }, (_, r) => rowName(song.key, r))
  /** on the BASS screen, PATTERN and BARS act on the bass lane */
  const bassDispatch = (a: SongAction) =>
    a.type === 'setPattern'
      ? dispatch({ type: 'setBassPattern', id: a.id })
      : a.type === 'setBars'
        ? dispatch({ type: 'setBassBars', bars: a.bars })
        : dispatch(a)

  useEffect(() => engine.setTempo(song.tempo), [engine, song.tempo])
  useEffect(() => engine.setSong(song), [engine, song])
  useEffect(() => engine.setBreak(buffer), [engine, buffer])
  useEffect(
    () =>
      engine.onStep((i, b) => {
        setPlayingStep(i)
        setBassStep(b ?? null)
      }),
    [engine],
  )
  // the song ran out: stop as if STOP was pressed
  useEffect(
    () =>
      engine.onEnd(() => {
        engine.stop()
        setIsPlaying(false)
      }),
    [engine],
  )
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
      const a = audioFiles.current.get(id) ?? (await s.getAudio(id))
      if (!a) throw new Error('missing')
      audioFiles.current.set(id, a)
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

  /** Loads a break file. Only the most recently started load (file or starter) may change the song. */
  async function loadFile(file: File, token = ++loadSeq.current) {
    setError(null)
    try {
      const { audio: decoded, bytes } = await decodeBreakFile(file, (b) => engine.decode(b))
      const { info, slices } = await analyseBreak(decoded, breakNameFromFile(file.name), await audioId(bytes))
      if (token !== loadSeq.current) return // a newer load started meanwhile
      setBuffers((m) => new Map(m).set(breakKey(info), decoded))
      if (info.id) {
        const a = { bytes, type: file.type || 'audio/wav' }
        audioFiles.current.set(info.id, a)
        store?.putAudio(info.id, a.bytes, a.type).then(recover, fail)
      }
      setError(null)
      setPickedSlice(null)
      setSelectedStep(null)
      dispatch({ type: 'loadBreak', info, slices })
    } catch (e) {
      if (token !== loadSeq.current) return
      setError(e instanceof BreakLoadError ? e.message : 'Something went wrong loading that file. Try another one.')
    }
  }

  /** A built-in break: fetched from the site, then loaded exactly like a dropped file. */
  async function loadStarter(file: string) {
    const token = ++loadSeq.current
    setError(null)
    setStarterBusy(true)
    try {
      let f: File
      try {
        const res = await fetch(starterUrl(file))
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        f = new File([await res.blob()], file, { type: 'audio/wav' })
      } catch {
        if (token === loadSeq.current) setError("Couldn't load that break. Check your connection and try again.")
        return
      }
      if (token === loadSeq.current) await loadFile(f, token)
    } finally {
      setStarterBusy(false)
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

  /** Stops the note screen following the playhead, keeping the bar in view. */
  function holdBassBar(b = bassShownBar) {
    setFollow(false)
    setBassBar(b)
  }

  /** Places a note, selects it, and hears it when nothing is playing. */
  function addNote(start: number, row: number) {
    const next = addBassNote(bassPattern, start, row)
    if (next === bassPattern) return
    holdBassBar()
    dispatch({ type: 'addBassNote', start, row })
    setBassSelected(next.notes.findIndex((n) => n.start === start))
    if (!isPlaying) void hearBass(row)
  }

  /** Plays a row's note in the song's bass sound, once its sample (if it has one) is ready. TUNE stops. */
  async function hearBass(row: number) {
    bass.stopTune()
    const waiting = bass.prepare()
    if (waiting) await waiting
    await engine.auditionBass(row)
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
    if (view === 'arrange' && lastPaintedBar(song.arrangement) < 0) return setArrangeHelp('Paint some bars with A, B or C first.')
    // on EXPORT, Space plays what RENDER would: the song if anything is arranged, else the pattern
    const songMode = view === 'arrange' || (view === 'export' && lastPaintedBar(song.arrangement) >= 0)
    bass.stopTune()
    const token = ++playSeq.current
    const start = () => {
      if (token !== playSeq.current) return // stopped, or started again, while the bass sample loaded
      engine.setMode(songMode ? 'song' : 'pattern')
      setFollow(true)
      setIsPlaying(true)
      engine.play().catch(() => setIsPlaying(false)) // audio refused to start
    }
    // a song on a library sample never starts on 808 SUB while the sample loads
    const waiting = bass.prepare()
    if (waiting) void waiting.then(start)
    else start()
  }
  function stop() {
    playSeq.current++
    engine.stop()
    setIsPlaying(false)
  }

  function showView(v: View) {
    if (v === view) return
    playSeq.current++
    if (isPlaying) stop()
    setArrangeHelp(null)
    setView(v)
  }

  async function refreshList() {
    setProjects(store ? await store.list().catch(() => []) : [])
  }

  function openHelp(place: HelpPlace = loadHelpPlace()) {
    setShowing(null)
    setPanelOpen(false)
    setHelpPlace(place)
    setHelpOpen(true)
  }
  function placeHelp(place: HelpPlace) {
    setHelpPlace(place)
    saveHelpPlace(place)
  }
  /** SHOW ME: HELP steps aside; the app switches to the control's view if it isn't on this one, and the strip explains it. */
  function showMe(ids: string[], from: HelpPlace) {
    setHelpOpen(false)
    const entry = pickEntry(ids, document)
    if (!isShown(entry) && entry.view && entry.view !== 'projects' && entry.view !== view) showView(entry.view)
    setShowing((s) => ({ entry, back: { ...from, entry: entry.id }, n: (s?.n ?? 0) + 1 }))
  }
  const endShowMe = useCallback(() => setShowing(null), [])

  function openPanel() {
    setHelpOpen(false)
    setShowing(null)
    setPanelMsg(null)
    setPanelOpen(true)
    void refreshList()
  }

  /** Puts a song on the panel as the open project: playback stops, undo starts afresh. */
  async function switchTo(id: string, opened: Song, written: boolean) {
    stop()
    recover() // a failure belonged to the project being left
    // a render belongs to the project being left: cancel it, and forget how the last one went. It can't be
    // stopped mid-way, so RENDER stays down until it has run out (renderExport's finally lets it go)
    rendering.current?.abort()
    setLastExport(null)
    setExportError(null)
    setPickedSlice(null)
    setSelectedStep(null)
    setViewBar(0)
    setFollow(true)
    setError(null)
    if (store) await attachAudio(store, opened)
    if (written) {
      markSaved(id, opened)
      store?.setLast(id).catch(() => {})
    }
    dispatch({ type: 'reset', song: opened })
    setProjectId(id)
  }

  async function openProject(id: string) {
    if (!store) return
    flush()
    const opened = await store.load(id).catch(() => null)
    if (!opened) return setPanelMsg("That project couldn't be opened.")
    await switchTo(id, opened, true)
    setPanelOpen(false)
  }

  async function newProject() {
    flush()
    // not written until it differs from a fresh song
    await switchTo(newProjectId(), createSong(), false)
    setPanelOpen(false)
  }

  async function duplicateProject() {
    flush()
    const id = newProjectId()
    const copy = { ...song, name: `${song.name} COPY`.slice(0, NAME_MAX) }
    try {
      await store?.save(id, copy)
    } catch {
      return setPanelMsg("The copy couldn't be saved.")
    }
    await switchTo(id, copy, true)
    await refreshList()
  }

  async function deleteProject() {
    if (!projectId) return
    cancel(projectId)
    if (store) {
      try {
        await store.remove(projectId)
      } catch {
        return setPanelMsg("That project couldn't be deleted.")
      }
    }
    const rest = store ? await store.list().catch(() => []) : []
    const next = rest[0] && store ? await store.load(rest[0].id).catch(() => null) : null
    if (next) await switchTo(rest[0].id, next, true)
    else await switchTo(newProjectId(), createSong(), false)
    setProjects(rest)
  }

  /** Renders the song as it is now to <file name>.wav; a project switch cancels it, a view switch doesn't. */
  async function renderExport() {
    // a loaded break whose audio isn't decoded yet can't render; a bass-only song can
    if ((song.break && !buffer) || rendering.current) return
    const snapshot = song
    const file = `${safeFileName(fileName, song.name)}.wav`
    const ctl = new AbortController()
    rendering.current = ctl
    setProgress(0)
    setExportError(null)
    try {
      const waiting = bass.prepare()
      const bassSample = waiting ? await waiting : null
      if (ctl.signal.aborted) return
      const r = await renderWav(snapshot, buffer, { signal: ctl.signal, onProgress: setProgress, bassSample })
      if (ctl.signal.aborted || r.range.kind === 'none') return
      downloadBlob(new Blob([r.wav], { type: 'audio/wav' }), file)
      setLastExport({ file, kind: r.range.kind, seconds: r.seconds, bytes: r.wav.byteLength, at: new Date() })
    } catch (e) {
      if (!ctl.signal.aborted) setExportError(`Couldn't render: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      if (rendering.current === ctl) {
        rendering.current = null
        setProgress(null)
      }
    }
  }

  async function exportProject(name: string) {
    const id = song.break?.id
    let audio = id ? (audioFiles.current.get(id) ?? null) : null
    if (id && !audio && store) audio = await store.getAudio(id).catch(() => null)
    const bassSample = await bass.fileSample()
    downloadBlob(new Blob([encodeProject(song, audio, bassSample)], { type: 'application/json' }), `${safeFileName(name, song.name)}.jungle`)
  }

  async function importProject(file: File) {
    setPanelMsg(null)
    try {
      if (file.size > 80 * 1024 * 1024) throw new ProjectFileError('That project file is too big.')
      const { song: opened, audio, bassSample } = await decodeProject(await file.text())
      if (audio) {
        const decoded = await decodeBreakBytes(audio.bytes, (b) => engine.decode(b)).catch(() => {
          throw new ProjectFileError("The break in that project file isn't audio we can read.")
        })
        audioFiles.current.set(audio.id, { bytes: audio.bytes, type: audio.type })
        setBuffers((m) => new Map(m).set(audio.id, decoded))
      }
      // into the library before the song opens, so it never shows as gone; if it can't be kept, it is
      if (bassSample) await bass.lib.importSample(bassSample, opened.bass.sound).catch(() => {})
      flush()
      const id = newProjectId()
      // a failed write leaves it to autosave, which retries and says NOT SAVED if it fails again
      const written = store ? await store.save(id, opened).then(() => true, () => false) : false
      await switchTo(id, opened, written)
      // after the switch, so a failure here stays with the imported project
      if (audio && store) await store.putAudio(audio.id, audio.bytes, audio.type).then(recover, fail)
      setPanelOpen(false)
    } catch (e) {
      setPanelMsg(e instanceof ProjectFileError ? e.message : "That project file couldn't be opened.")
    }
  }

  useKeyboard({
    togglePlay: () => (isPlaying ? stop() : play()),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    // the step keys act on steps you can see, so they rest while ARRANGE is lit
    clearSelected: () => view === 'steps' && selected !== null && dispatch({ type: 'clearStep', index: selected }),
    muteSelected: () => view === 'steps' && step && dispatch({ type: 'setStep', index: selected!, patch: { muted: !step.muted } }),
    selectPrev: () => view === 'steps' && song.break && selectStep(((selected ?? 0) - 1 + pattern.steps.length) % pattern.steps.length),
    hearSlice: (i) => song.break && i < song.slices.length && pickSlice(i),
    selectNext: () => view === 'steps' && song.break && selectStep(selected === null ? 0 : (selected + 1) % pattern.steps.length),
    toggleHelp: () => (helpOpen ? setHelpOpen(false) : openHelp()),
  }, panelOpen ? 'off' : helpOpen ? 'help' : 'all')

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
        <Header projectName={song.name} saveStatus={saveStatus} onProjects={openPanel} view={view} onView={showView} helpOpen={helpOpen} onHelp={() => (helpOpen ? setHelpOpen(false) : openHelp())} />
        {view === 'bass' ? (
          <BassSection
            sound={bass.shown}
            records={bass.lib.records}
            notice={bass.notice}
            tuning={bass.tuning}
            dispatch={bass.edit}
            onAnyPress={bass.clearNotice}
            onHear={() => void hearBass(bassSel !== null ? bassPattern.notes[bassSel].row : 0)}
            onPick={bass.pick}
            onLoad={(files) => void bass.load(files)}
            onRemove={(id) => void bass.remove(id)}
            onTune={() => void bass.toggleTune(() => isPlaying && stop())}
            onNote={bass.note}
            onFine={bass.fine}
          />
        ) : (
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
              <EmptyWindow error={error} onLoadFile={(f) => void loadFile(f)} onStarter={(f) => void loadStarter(f)} busy={starterBusy} />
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
        )}
        {view === 'bass' || (view === 'arrange' && arrangeLane === 'bass') ? (
          <TransportRow tempo={song.tempo} swing={song.swing} current={song.bass.current} bars={bassPattern.bars} canUndo={canUndo} canRedo={canRedo} dispatch={bassDispatch} vary={false} keyLabel={view === 'bass' ? `${song.key.root} ${SCALE_WORD[song.key.scale]}` : undefined}>
            {view === 'bass' && <LinePanel current={bassPattern.line ?? null} onPick={(id) => dispatch({ type: 'bassLine', id })} />}
          </TransportRow>
        ) : (
          <TransportRow tempo={song.tempo} swing={song.swing} current={song.current} bars={pattern.bars} canUndo={canUndo} canRedo={canRedo} dispatch={dispatch}>
            <GroovePanel current={pattern.preset ?? null} disabled={song.break === null} onPick={(id) => dispatch({ type: 'groove', id, seed: Date.now() })} />
          </TransportRow>
        )}
        {view === 'bass' ? (
          <BassNotesSection
            pattern={bassPattern}
            bar={bassShownBar}
            rowNames={rowNames}
            playingStep={bassStep}
            selected={bassSel}
            isPlaying={isPlaying}
            onSelect={(i) => {
              // the arrows can pick a note in another bar: show it
              const n = i !== null ? bassPattern.notes[i] : undefined
              holdBassBar(n ? Math.floor(n.start / STEPS_PER_BAR) : bassShownBar)
              setBassSelected(i)
            }}
            onAdd={addNote}
            onResize={(index, length) => dispatch({ type: 'resizeBassNote', index, length })}
            onDelete={(index) => {
              dispatch({ type: 'deleteBassNote', index })
              setBassSelected(null)
            }}
            onToggleSlide={(index) => dispatch({ type: 'toggleBassSlide', index })}
            onBar={holdBassBar}
            onPlay={play}
            onStop={stop}
          />
        ) : view === 'steps' ? (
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
        ) : view === 'export' ? (
          <ExportSection
            song={song}
            range={range}
            fileName={fileName}
            onFileName={(value) => setExportName({ value, forName: song.name, forId: projectId })}
            onRender={() => void renderExport()}
            progress={progress}
            last={lastExport}
            error={exportError}
          />
        ) : (
          <ArrangeSection
            arrangement={song.arrangement}
            patterns={song.patterns}
            current={song.current}
            bassPatterns={song.bass.patterns}
            bassCurrent={song.bass.current}
            mix={song.mix}
            lane={arrangeLane}
            onLane={setArrangeLane}
            onMix={(lane, patch) => dispatch({ type: 'setLaneMix', lane, patch })}
            playingBar={playingStep !== null ? Math.floor(playingStep / STEPS_PER_BAR) : null}
            isPlaying={isPlaying}
            help={arrangeHelp}
            onPaint={(lane, from, to) => {
              setArrangeHelp(null)
              dispatch({ type: lane === 'bass' ? 'paintBassBars' : 'paintBars', from, to })
            }}
            onClear={(lane, from, to) => dispatch({ type: lane === 'bass' ? 'clearBassBars' : 'clearBars', from, to })}
            onSection={(bar, name) => dispatch({ type: 'setSection', bar, name })}
            onLoop={(start, end) => dispatch({ type: 'setLoop', start, end })}
            onToggleLoop={() => dispatch({ type: 'toggleLoop' })}
            onPlay={play}
            onStop={stop}
          />
        )}
      </Chassis>
      {showing && <ShowMe key={showing.n} entry={showing.entry} onBack={() => openHelp(showing.back)} onDone={endShowMe} />}
      {helpOpen && <HelpPanel place={helpPlace} onPlace={placeHelp} onShowMe={showMe} onClose={() => setHelpOpen(false)} />}
      {panelOpen && (
        <ProjectsPanel
          projects={projects}
          currentId={projectId}
          currentName={song.name}
          storageOff={saveStatus === 'off'}
          message={panelMsg}
          onOpen={(id) => void openProject(id)}
          onNew={() => void newProject()}
          onRename={(name) => dispatch({ type: 'rename', name })}
          onDuplicate={() => void duplicateProject()}
          onDelete={() => void deleteProject()}
          onExport={(name) => void exportProject(name)}
          onImport={(f) => void importProject(f)}
          onClose={() => setPanelOpen(false)}
        />
      )}
    </div>
  )
}

export default App
