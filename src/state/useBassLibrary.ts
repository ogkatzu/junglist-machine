import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isSampleId, SAMPLE_START, type BassSound, type BassValues } from '../model/bass'
import { bassNameFromFile, HOME_MAX, HOME_MIN, nudgeFine, nudgeHome, sortRecords, type BassRecord } from '../model/bassLibrary'
import { audioId, sanitizeBassRecord } from '../model/sanitize'
import { guessHome } from '../audio/analysis/pitch'
import type { BassSample } from '../audio/bassVoice'
import { mono } from '../audio/load'
import type { FileBassSample } from '../storage/projectFile'
import type { ProjectStore } from '../storage/store'

/** Longer files are not bass one-shots. */
const MAX_SECONDS = 20
const UNNAMED = 'BASS SAMPLE'

export interface BassLibrary {
  /** the library has been read from storage */
  ready: boolean
  /** A–Z */
  records: BassRecord[]
  /** adds the files that decode, are 20 s or shorter and aren't in the library yet; added is the last new id */
  load(files: File[]): Promise<{ added: string | null; skipped: number }>
  remove(id: string): Promise<void>
  /** moves the home note and fine tuning, and saves at once */
  tune(id: string, change: { semitones?: number; fineSteps?: number }): void
  /** keeps the fader values a sample was last played with */
  remember(id: string, values: BassValues): void
  /** the decoded sample with its current tuning, or null while it decodes (it starts decoding) */
  sample(id: string): BassSample | null
  /** resolves once the library is read and the sample decoded: null if it isn't in the library or won't decode */
  whenSample(id: string): Promise<BassSample | null>
  /** a .jungle file's sample: added if absent; a sample already here keeps this computer's tuning */
  importSample(s: FileBassSample & { id: string }, values: BassValues): Promise<void>
}

/** The song's sound is a sample this library doesn't have. Never true before the library is read. */
export function missingSample(sound: BassSound, lib: Pick<BassLibrary, 'ready' | 'records'>): boolean {
  return lib.ready && isSampleId(sound.id) && !lib.records.some((r) => r.id === sound.id)
}

const valuesOf = (v: BassValues): BassValues => ({ grit: v.grit, filter: v.filter, tail: v.tail, glide: v.glide, loop: v.loop })
const sameValues = (a: BassValues, b: BassValues) =>
  a.grit === b.grit && a.filter === b.filter && a.tail === b.tail && a.glide === b.glide && a.loop === b.loop
const clampHome = (m: number) => Math.min(HOME_MAX, Math.max(HOME_MIN, Math.round(m)))

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

const saveFailed = (e: unknown) => console.error('could not save the bass library', e)

export function useBassLibrary(store: ProjectStore | null, decode: (b: ArrayBuffer) => Promise<AudioBuffer>): BassLibrary {
  const [records, setRecords] = useState<BassRecord[]>([])
  const [ready, setReady] = useState(false)
  // decoded sounds; a new map when one is added, so sample() gives a new answer
  const [buffers, setBuffers] = useState<ReadonlyMap<string, AudioBuffer>>(() => new Map())
  const current = useRef<BassRecord[]>([])
  const read = useRef(deferred())
  // every decode started (or a load's ready result), by id: never decoded twice
  const decoding = useRef(new Map<string, Promise<AudioBuffer | null>>())
  const made = useRef(new Map<string, BassSample>())
  const mounted = useRef(true)
  const decodeRef = useRef(decode)
  // callers may hold a whenSample from before the store opened
  const storeRef = useRef(store)
  useEffect(() => {
    decodeRef.current = decode
    storeRef.current = store
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const commit = useCallback((next: BassRecord[]) => {
    current.current = next
    if (mounted.current) setRecords(next)
  }, [])

  useEffect(() => {
    if (!store) return
    let alive = true
    store
      .listBassSounds()
      .then((list) => {
        if (!alive) return
        // keep anything added while the list was being read
        const ids = new Set(list.map((r) => r.id))
        commit(sortRecords([...list, ...current.current.filter((r) => !ids.has(r.id))]))
        setReady(true)
      })
      .catch((e) => {
        if (alive) console.error('could not read the bass library', e)
      })
      .finally(() => {
        if (alive) read.current.resolve()
      })
    return () => {
      alive = false
    }
  }, [store, commit])

  const find = (id: string) => current.current.find((r) => r.id === id)

  const keep = useCallback((id: string, buffer: AudioBuffer) => {
    if (mounted.current) setBuffers((m) => new Map(m).set(id, buffer))
  }, [])

  const decodeOnce = useCallback(
    (id: string): Promise<AudioBuffer | null> => {
      const running = decoding.current.get(id)
      if (running) return running
      const db = storeRef.current
      if (!db) return Promise.resolve(null)
      const p = db
        .getAudio(id)
        .then((a) => (a ? decodeRef.current(a.bytes) : null))
        .catch(() => null)
        .then((buffer) => {
          if (buffer && decoding.current.get(id) === p) keep(id, buffer)
          return buffer
        })
      // a failed decode stays in the map, so it isn't tried again on every render
      decoding.current.set(id, p)
      return p
    },
    [keep],
  )

  /** The same object for the same buffer and tuning, so effects that depend on it don't rerun. */
  const build = useCallback((r: BassRecord, buffer: AudioBuffer): BassSample => {
    const old = made.current.get(r.id)
    if (old && old.buffer === buffer && old.home === r.home && old.fine === r.fine) return old
    const s: BassSample = { id: r.id, buffer, home: r.home, fine: r.fine }
    made.current.set(r.id, s)
    return s
  }, [])

  const sample = useCallback(
    (id: string): BassSample | null => {
      const r = records.find((x) => x.id === id)
      if (!r) return null
      const buffer = buffers.get(id)
      if (buffer) return build(r, buffer)
      void decodeOnce(id)
      return null
    },
    [records, buffers, build, decodeOnce],
  )

  const whenSample = useCallback(
    async (id: string): Promise<BassSample | null> => {
      await read.current.promise
      if (!find(id)) return null
      const buffer = await decodeOnce(id)
      const r = find(id)
      return buffer && r ? build(r, buffer) : null
    },
    [build, decodeOnce],
  )

  const load = useCallback(
    async (files: File[]) => {
      let added: string | null = null
      let skipped = 0
      for (const file of files) {
        try {
          if (!store) throw new Error('no storage yet')
          const bytes = await file.arrayBuffer()
          const id = await audioId(bytes)
          if (find(id)) throw new Error('already in the library')
          // decoding may take the bytes over, so it gets a copy
          const buffer = await decodeRef.current(bytes.slice(0))
          if (buffer.duration > MAX_SECONDS) throw new Error('too long')
          const r: BassRecord = {
            id,
            name: bassNameFromFile(file.name) || UNNAMED,
            home: clampHome(guessHome(mono(buffer), buffer.sampleRate)),
            fine: 0,
            last: SAMPLE_START,
            addedAt: Date.now(),
          }
          await store.putAudio(id, bytes, file.type || 'audio/wav')
          await store.putBassSound(r)
          decoding.current.set(id, Promise.resolve(buffer))
          keep(id, buffer)
          commit(sortRecords([...current.current, r]))
          added = id
        } catch {
          skipped++
        }
      }
      return { added, skipped }
    },
    [store, commit, keep],
  )

  const remove = useCallback(
    async (id: string) => {
      if (!store) return
      await store.removeBassSound(id)
      decoding.current.delete(id)
      made.current.delete(id)
      if (mounted.current)
        setBuffers((m) => {
          const next = new Map(m)
          next.delete(id)
          return next
        })
      commit(current.current.filter((r) => r.id !== id))
    },
    [store, commit],
  )

  const replace = useCallback(
    (next: BassRecord) => {
      commit(current.current.map((r) => (r.id === next.id ? next : r)))
      store?.putBassSound(next).catch(saveFailed)
    },
    [store, commit],
  )

  const tune = useCallback(
    (id: string, change: { semitones?: number; fineSteps?: number }) => {
      const r = find(id)
      if (!r) return
      const next = nudgeFine(nudgeHome(r, change.semitones ?? 0), change.fineSteps ?? 0)
      if (next.home !== r.home || next.fine !== r.fine) replace(next)
    },
    [replace],
  )

  const remember = useCallback(
    (id: string, values: BassValues) => {
      const r = find(id)
      if (r && !sameValues(r.last, values)) replace({ ...r, last: valuesOf(values) })
    },
    [replace],
  )

  const importSample = useCallback(
    async (s: FileBassSample & { id: string }, values: BassValues) => {
      await read.current.promise
      if (!store || find(s.id)) return
      const r = sanitizeBassRecord({ id: s.id, name: s.name || UNNAMED, home: s.home, fine: s.fine, last: valuesOf(values), addedAt: Date.now() })
      if (!r) return
      await store.putAudio(r.id, s.bytes, s.type || 'audio/wav')
      await store.putBassSound(r)
      if (!find(r.id)) commit(sortRecords([...current.current, r]))
    },
    [store, commit],
  )

  return useMemo(
    () => ({ ready, records, load, remove, tune, remember, sample, whenSample, importSample }),
    [ready, records, load, remove, tune, remember, sample, whenSample, importSample],
  )
}
