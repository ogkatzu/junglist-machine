import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioEngine } from '../audio/engine'
import type { BassSample } from '../audio/bassVoice'
import { isSampleId, SAMPLE_START, SUB_808, SUB_808_START, voiceSound, type BassSound } from '../model/bass'
import type { Song } from '../model/song'
import type { FileBassSample } from '../storage/projectFile'
import type { ProjectStore } from '../storage/store'
import type { SongAction } from './songReducer'
import { missingSample, useBassLibrary, type BassLibrary } from './useBassLibrary'

export const GONE_NOTICE = "THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB"
const skippedNotice = (n: number) => `${n} ${n === 1 ? 'FILE' : 'FILES'} SKIPPED: NOT A SOUND OR TOO LONG`
const duplicatesNotice = (n: number) => `${n} ALREADY LOADED`
// both at once: short enough to fit the list header
const bothNotice = (duplicates: number, skipped: number) => `${duplicates} ALREADY LOADED · ${skipped} NOT A SOUND OR TOO LONG`

export interface BassSoundControls {
  lib: BassLibrary
  /** what the BASS screen shows: 808 SUB with its start settings while the song's sample is missing */
  shown: BassSound
  notice: string | null
  tuning: boolean
  /** null when the song's sound needs nothing loaded; else resolves once its sample is decoded and with the engine */
  prepare(): Promise<BassSample | null> | null
  /** a fader, RESET or ONCE / LOOP edit; with the sample missing it makes the song an 808 SUB song first */
  edit(a: SongAction): void
  pick(id: string): void
  load(files: File[]): Promise<void>
  remove(id: string): Promise<void>
  /** TUNE: starts (calling stopSong first) or stops */
  toggleTune(stopSong: () => void): Promise<void>
  stopTune(): void
  note(semitones: 1 | -1): void
  fine(steps: 1 | -1): void
  clearNotice(): void
  /** the song's sample as a .jungle file carries it, or null */
  fileSample(): Promise<FileBassSample | null>
}

/** The BASS screen's sound: the library, what the engine plays, TUNE, and the missing-sample rule. */
export function useBassSound({
  engine,
  store,
  project,
  song,
  dispatch,
  onBassScreen,
}: {
  engine: AudioEngine
  /** undefined while storage opens; null when the browser refuses it */
  store: ProjectStore | null | undefined
  /** the open project's id: a new one means another song, whose faders aren't a move */
  project: string | null
  song: Song
  dispatch(a: SongAction): void
  onBassScreen: boolean
}): BassSoundControls {
  const lib = useBassLibrary(store, (b) => engine.decode(b))
  const sound = song.bass.sound
  const missing = missingSample(sound, lib)
  const record = lib.records.find((r) => r.id === sound.id) ?? null
  const shown = voiceSound(sound, !missing)
  const [notice, setNotice] = useState<string | null>(null)
  const [tuningId, setTuningId] = useState<string | null>(null)
  const soundId = useRef(sound.id)
  useEffect(() => {
    soundId.current = sound.id
  })

  // a notice and TUNE belong to the BASS screen; TUNE also to the sound it started on
  const tuning = tuningId !== null && tuningId === sound.id && record !== null && onBassScreen
  if (tuningId !== null && !tuning) setTuningId(null)
  if (notice !== null && !onBassScreen) setNotice(null)

  const sample = isSampleId(sound.id) ? lib.sample(sound.id) : null
  useEffect(() => engine.setBassSample(sample), [engine, sample])

  // fader moves, RESET, ONCE / LOOP, undo and redo: the sample remembers where you left it. Opening or
  // switching to a song, a pick and the library arriving are not moves, so they write nothing
  const seen = useRef({ project, sound })
  useEffect(() => {
    const before = seen.current
    seen.current = { project, sound }
    const moved = before.project === project && before.sound !== sound && before.sound.id === sound.id
    if (moved && lib.records.some((r) => r.id === sound.id)) lib.remember(sound.id, sound)
  }, [lib, project, sound])

  // stops on START, HEAR, another sound, leaving the screen and unmount (the cleanup)
  useEffect(() => {
    if (!tuning) return
    void engine.tune(true)
    return () => void engine.tune(false)
  }, [engine, tuning])

  const waitable = isSampleId(sound.id) && store !== null
  const prepare = useCallback((): Promise<BassSample | null> | null => {
    if (!waitable) return null
    const id = soundId.current
    return lib.whenSample(id).then((s) => {
      // the song may have moved on while it decoded; its own effect hands the engine the right one
      if (soundId.current === id) engine.setBassSample(s)
      return s
    })
  }, [waitable, lib, engine])

  const clearNotice = useCallback(() => setNotice(null), [])
  const stopTune = useCallback(() => setTuningId(null), [])

  function edit(a: SongAction) {
    setNotice(null)
    if (!missing) return dispatch(a)
    // one undo step back to the song as it was
    if (a.type === 'setBassSound') dispatch({ type: 'bassSound', id: SUB_808, values: { ...SUB_808_START, ...a.patch } })
    else if (a.type === 'resetBassSound') dispatch({ type: 'bassSound', id: SUB_808, values: SUB_808_START })
    else {
      dispatch({ type: 'bassSound', id: SUB_808, values: SUB_808_START })
      dispatch(a)
    }
  }

  function pick(id: string) {
    setNotice(null)
    // the lit line changes nothing (a missing sample's lit 808 SUB makes it an 808 SUB song)
    if (id === sound.id) return
    setTuningId(null)
    const values = id === SUB_808 ? SUB_808_START : (lib.records.find((r) => r.id === id)?.last ?? SAMPLE_START)
    dispatch({ type: 'bassSound', id, values })
  }

  async function load(files: File[]) {
    setNotice(null)
    const { added, skipped, duplicates } = await lib.load(files)
    if (duplicates > 0 && skipped > 0) setNotice(bothNotice(duplicates, skipped))
    else if (duplicates > 0) setNotice(duplicatesNotice(duplicates))
    else if (skipped > 0) setNotice(skippedNotice(skipped))
    if (added) {
      setTuningId(null)
      // a new sample starts from the start settings
      dispatch({ type: 'bassSound', id: added, values: SAMPLE_START })
    }
  }

  async function remove(id: string) {
    setNotice(null)
    await lib.remove(id)
  }

  async function toggleTune(stopSong: () => void) {
    setNotice(null)
    if (tuning) return setTuningId(null)
    if (!record) return
    stopSong()
    const id = record.id
    // a sample that won't decode has nothing to tune to
    const s = await prepare()
    if (s && soundId.current === id) setTuningId(id)
  }

  function note(semitones: 1 | -1) {
    setNotice(null)
    if (record) lib.tune(record.id, { semitones })
  }

  function fine(steps: 1 | -1) {
    setNotice(null)
    if (record) lib.tune(record.id, { fineSteps: steps })
  }

  async function fileSample(): Promise<FileBassSample | null> {
    if (!record || !store) return null
    const a = await store.getAudio(record.id).catch(() => null)
    return a ? { name: record.name, home: record.home, fine: record.fine, bytes: a.bytes, type: a.type } : null
  }

  return {
    lib,
    shown,
    notice: notice ?? (missing ? GONE_NOTICE : null),
    tuning,
    prepare,
    edit,
    pick,
    load,
    remove,
    toggleTune,
    stopTune,
    note,
    fine,
    clearNotice,
    fileSample,
  }
}
