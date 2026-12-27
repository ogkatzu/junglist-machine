import { act, renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { SAMPLE_START, SUB_808, SUB_808_START, type BassValues } from '../model/bass'
import type { BassRecord } from '../model/bassLibrary'
import { audioId } from '../model/sanitize'
import { memoryStore, type ProjectStore } from '../storage/store'
import { fakeAudioBuffer } from '../test/fakeAudio'
import { missingSample, useBassLibrary } from './useBassLibrary'

const RATE = 8000

/** Fake file bytes that say what they decode to: [seconds, hz, salt]. hz 0 = not audio. */
function bytesOf(seconds: number, hz: number, salt = 0): ArrayBuffer {
  return new Float32Array([seconds, hz, salt]).buffer
}

function fileOf(name: string, seconds: number, hz: number, salt = 0, type = 'audio/wav'): File {
  return new File([bytesOf(seconds, hz, salt)], name, { type })
}

/** Decodes bytesOf: a steady sine of `hz` for `seconds`. Like the browser, it rejects what isn't audio. */
const fakeDecode = vi.fn(async (b: ArrayBuffer): Promise<AudioBuffer> => {
  const [seconds, hz] = new Float32Array(b)
  if (!hz) throw new DOMException('Unable to decode audio data', 'EncodingError')
  const n = Math.round(seconds * RATE)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = 0.8 * Math.sin((2 * Math.PI * hz * i) / RATE)
  return fakeAudioBuffer(out, RATE)
})

beforeEach(() => {
  fakeDecode.mockClear()
})

async function ready(store: ProjectStore | null | undefined = memoryStore(), decode = fakeDecode) {
  const hook = renderHook(({ s }) => useBassLibrary(s, decode), { initialProps: { s: store } })
  if (store !== undefined) await waitFor(() => expect(hook.result.current.ready).toBe(true))
  return hook
}

async function stored(store: ProjectStore, name: string, hz: number, salt = 0): Promise<BassRecord> {
  const bytes = bytesOf(1, hz, salt)
  const id = await audioId(bytes)
  const r: BassRecord = { id, name, home: 40, fine: 20, last: { ...SAMPLE_START, grit: 0.5 }, addedAt: 1 }
  await store.putAudio(id, bytes, 'audio/wav')
  await store.putBassSound(r)
  return r
}

describe('useBassLibrary', () => {
  test('load adds files, guesses home and skips duplicates and long files', async () => {
    const store = memoryStore()
    const { result } = await ready(store)
    let out = { added: null as string | null, skipped: -1, duplicates: -1 }
    await act(async () => {
      out = await result.current.load([
        fileOf('Dred Bass - 4A.wav', 1, 55),
        fileOf('copy.wav', 1, 55),
        fileOf('long.wav', 25, 55, 1),
        fileOf('junk.wav', 1, 0, 2),
      ])
    })
    const id = await audioId(bytesOf(1, 55))
    expect(out).toEqual({ added: id, skipped: 2, duplicates: 1 })
    expect(result.current.records).toEqual([
      { id, name: 'DRED BASS', home: 33, fine: 0, last: SAMPLE_START, addedAt: expect.any(Number) },
    ])
    expect(await store.listBassSounds()).toEqual(result.current.records)
    expect(await store.getAudio(id)).toEqual({ bytes: bytesOf(1, 55), type: 'audio/wav' })

    // already in the library: counted apart from the files that aren't sounds
    await act(async () => {
      out = await result.current.load([fileOf('again.wav', 1, 55)])
    })
    expect(out).toEqual({ added: null, skipped: 0, duplicates: 1 })
    expect(result.current.records).toHaveLength(1)
  })

  test('load names a nameless file BASS SAMPLE, clamps a very low home and keeps the decoded sound', async () => {
    const { result } = await ready()
    await act(async () => {
      await result.current.load([fileOf('.wav', 1, 22, 0, '')])
    })
    const [r] = result.current.records
    expect(r.name).toBe('BASS SAMPLE')
    expect(r.home).toBeGreaterThanOrEqual(21)
    const calls = fakeDecode.mock.calls.length
    const s = result.current.sample(r.id)
    expect(s).toMatchObject({ id: r.id, home: r.home, fine: 0 })
    expect(s?.buffer.duration).toBe(1)
    expect(fakeDecode.mock.calls.length).toBe(calls)
  })

  test('sample decodes once from storage, follows the tuning and stays the same object between renders', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result, rerender } = await ready(store)
    expect(result.current.sample(r.id)).toBeNull()
    expect(result.current.sample(r.id)).toBeNull()
    await waitFor(() => expect(result.current.sample(r.id)).not.toBeNull())
    expect(fakeDecode).toHaveBeenCalledTimes(1)
    const s = result.current.sample(r.id)
    expect(s).toMatchObject({ id: r.id, home: 40, fine: 20 })
    rerender({ s: store })
    expect(result.current.sample(r.id)).toBe(s)
    act(() => result.current.tune(r.id, { semitones: 1 }))
    expect(result.current.sample(r.id)).toMatchObject({ home: 41, fine: 20 })
    expect(result.current.sample('f'.repeat(64))).toBeNull()
  })

  test('whenSample waits for the library and the decode', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result, rerender } = renderHook(({ s }) => useBassLibrary(s, fakeDecode), {
      initialProps: { s: undefined as ProjectStore | undefined },
    })
    const pending = result.current.whenSample(r.id)
    const gone = result.current.whenSample('f'.repeat(64))
    rerender({ s: store })
    await expect(pending).resolves.toMatchObject({ id: r.id, home: 40, fine: 20 })
    await expect(gone).resolves.toBeNull()
    expect(fakeDecode).toHaveBeenCalledTimes(1)
  })

  test('reads the library and decodes once under StrictMode', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const list = vi.spyOn(store, 'listBassSounds')
    const { result } = renderHook(() => useBassLibrary(store, fakeDecode), { wrapper: StrictMode })
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.records).toEqual([r])
    result.current.sample(r.id)
    await waitFor(() => expect(result.current.sample(r.id)).not.toBeNull())
    expect(fakeDecode).toHaveBeenCalledTimes(1)
    expect(list.mock.calls.length).toBeLessThanOrEqual(2)
  })

  test('load before the library is read never overwrites a tuned sample', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    // the library read stays out until the load has hashed its file
    let open!: () => void
    const gate = new Promise<void>((res) => (open = res))
    const list = store.listBassSounds.bind(store)
    store.listBassSounds = () => gate.then(list)
    const { result } = renderHook(() => useBassLibrary(store, fakeDecode))
    expect(result.current.ready).toBe(false)
    let out = { added: null as string | null, skipped: -1, duplicates: -1 }
    await act(async () => {
      const loading = result.current.load([fileOf('Dred.wav', 1, 55)])
      await audioId(bytesOf(1, 55))
      await new Promise((res) => setTimeout(res, 20))
      open()
      out = await loading
    })
    expect(out).toEqual({ added: null, skipped: 0, duplicates: 1 })
    expect(await store.listBassSounds()).toEqual([r])
    expect(result.current.records).toEqual([r])
  })

  test('load asks storage when the library list could not be read', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const list = store.listBassSounds.bind(store)
    store.listBassSounds = vi.fn().mockRejectedValueOnce(new Error('busy')).mockImplementation(list)
    const { result } = renderHook(() => useBassLibrary(store, fakeDecode))
    await waitFor(() => expect(err).toHaveBeenCalled())
    let out = { added: null as string | null, skipped: -1, duplicates: -1 }
    await act(async () => {
      out = await result.current.load([fileOf('Dred.wav', 1, 55), fileOf('new.wav', 1, 80, 3)])
    })
    expect(out).toEqual({ added: await audioId(bytesOf(1, 80, 3)), skipped: 0, duplicates: 1 })
    expect((await list()).find((x) => x.id === r.id)).toEqual(r)
    expect(result.current.ready).toBe(false)
    err.mockRestore()
  })

  test('overlapping loads and imports of the same sound add it once', async () => {
    const store = memoryStore()
    const bytes = bytesOf(1, 55)
    const id = await audioId(bytes)
    const put = vi.spyOn(store, 'putBassSound')
    // decoding is slow, so all three are in flight at once
    let open!: () => void
    const gate = new Promise<void>((res) => (open = res))
    const slow = vi.fn((b: ArrayBuffer) => gate.then(() => fakeDecode(b)))
    const { result } = await ready(store, slow)
    let outs: { added: string | null; skipped: number; duplicates: number }[] = []
    await act(async () => {
      const both = Promise.all([result.current.load([fileOf('a.wav', 1, 55)]), result.current.load([fileOf('b.wav', 1, 55)])])
      // both loads have hashed their file before the import starts
      await new Promise((res) => setTimeout(res, 30))
      const importing = result.current.importSample({ id, name: 'C', home: 30, fine: 0, bytes, type: 'audio/wav' }, SAMPLE_START)
      await new Promise((res) => setTimeout(res, 10))
      open()
      await importing
      outs = await both
    })
    expect(result.current.records).toHaveLength(1)
    expect(put).toHaveBeenCalledTimes(1)
    expect(outs.reduce((n, o) => n + o.duplicates, 0)).toBeGreaterThanOrEqual(1)
  })

  test('whenSample does not hang after unmount', async () => {
    const { result, unmount } = renderHook(() => useBassLibrary(undefined, fakeDecode))
    const pending = result.current.whenSample('f'.repeat(64))
    unmount()
    await expect(pending).resolves.toBeNull()
  })

  test('with storage refused the library is ready and empty, and load, import, tune, remember and remove all settle', async () => {
    const { result } = await ready(null)
    expect(result.current.records).toEqual([])
    const bytes = bytesOf(1, 55)
    const id = await audioId(bytes)
    expect(missingSample({ id, ...SAMPLE_START }, result.current)).toBe(true)
    let out = { added: 'x' as string | null, skipped: -1, duplicates: -1 }
    await act(async () => {
      await result.current.importSample({ id, name: 'WOBBLE', home: 40, fine: 0, bytes, type: 'audio/wav' }, SAMPLE_START)
      out = await result.current.load([fileOf('a.wav', 1, 55), fileOf('b.wav', 1, 80, 1)])
    })
    expect(out).toEqual({ added: null, skipped: 2, duplicates: 0 })
    await expect(result.current.whenSample(id)).resolves.toBeNull()
    act(() => {
      result.current.tune(id, { semitones: 1 })
      result.current.remember(id, SAMPLE_START)
    })
    await act(() => result.current.remove(id))
    expect(result.current.records).toEqual([])
  })

  test('two tunes in one go both count and are saved', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    act(() => {
      result.current.tune(r.id, { semitones: 1 })
      result.current.tune(r.id, { semitones: 1, fineSteps: -1 })
    })
    expect(result.current.records[0]).toMatchObject({ home: 42, fine: 10 })
    await waitFor(async () => expect((await store.listBassSounds())[0]).toMatchObject({ home: 42, fine: 10 }))
  })

  test('remove drops the record and the audio', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    await act(() => result.current.remove(r.id))
    expect(result.current.records).toEqual([])
    expect(await store.listBassSounds()).toEqual([])
    expect(await store.getAudio(r.id)).toBeNull()
    expect(result.current.sample(r.id)).toBeNull()
  })

  test('tune moves home and fine and saves', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    act(() => result.current.tune(r.id, { semitones: -2, fineSteps: 1 }))
    expect(result.current.records[0]).toMatchObject({ home: 38, fine: 30 })
    act(() => result.current.tune(r.id, { fineSteps: 5 }))
    expect(result.current.records[0]).toMatchObject({ home: 38, fine: 50 })
    await waitFor(async () => expect((await store.listBassSounds())[0]).toMatchObject({ home: 38, fine: 50 }))
  })

  test('tune keeps the change when saving fails', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    store.putBassSound = () => Promise.reject(new Error('full'))
    act(() => result.current.tune(r.id, { semitones: 1 }))
    expect(result.current.records[0].home).toBe(41)
    await waitFor(() => expect(err).toHaveBeenCalled())
    err.mockRestore()
  })

  test('undo writes the restored values to last', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    const put = vi.spyOn(store, 'putBassSound')
    const moved: BassValues = { ...r.last, grit: 0.9 }
    act(() => result.current.remember(r.id, { id: r.id, ...moved } as BassValues))
    expect(result.current.records[0].last).toEqual(moved)
    // undo hands the old values back
    act(() => result.current.remember(r.id, r.last))
    expect(result.current.records[0].last).toEqual(r.last)
    // the same values again write nothing
    act(() => result.current.remember(r.id, r.last))
    act(() => result.current.remember('f'.repeat(64), moved))
    expect(put).toHaveBeenCalledTimes(2)
    await waitFor(async () => expect((await store.listBassSounds())[0].last).toEqual(r.last))
  })

  test('song with a sample id is not treated as missing before the library is ready', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result, rerender } = renderHook(({ s }) => useBassLibrary(s, fakeDecode), {
      initialProps: { s: undefined as ProjectStore | undefined },
    })
    const absent = { id: 'f'.repeat(64), ...SAMPLE_START }
    const present = { id: r.id, ...SAMPLE_START }
    expect(result.current.ready).toBe(false)
    expect(missingSample(absent, result.current)).toBe(false)
    rerender({ s: store })
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(missingSample(absent, result.current)).toBe(true)
    expect(missingSample(present, result.current)).toBe(false)
    expect(missingSample({ id: SUB_808, ...SUB_808_START }, result.current)).toBe(false)
  })

  test('importSample keeps an existing record\'s tuning', async () => {
    const store = memoryStore()
    const r = await stored(store, 'DRED', 55)
    const { result } = await ready(store)
    const bytes = bytesOf(1, 55)
    await act(() => result.current.importSample({ id: r.id, name: 'OTHER', home: 30, fine: -10, bytes, type: 'audio/wav' }, SUB_808_START))
    expect(result.current.records).toEqual([r])

    const newBytes = bytesOf(1, 80, 9)
    const id = await audioId(newBytes)
    await act(() => result.current.importSample({ id, name: 'NEW ONE', home: 30, fine: -10, bytes: newBytes, type: 'audio/wav' }, SAMPLE_START))
    expect(result.current.records.map((x) => x.name)).toEqual(['DRED', 'NEW ONE'])
    expect(result.current.records[1]).toMatchObject({ id, home: 30, fine: -10, last: SAMPLE_START })
    expect(await store.getAudio(id)).toEqual({ bytes: newBytes, type: 'audio/wav' })
    expect(await store.listBassSounds()).toEqual(result.current.records)
  })
})
