import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { chopEqual } from '../model/breakInfo'
import { createSong, type Song } from '../model/song'
import { idbStore } from './idb'
import type { BassRecord } from '../model/bassLibrary'
import { memoryStore, type ProjectStore } from './store'

const withBreak = (name: string, audio: string): Song => ({
  ...createSong(name),
  break: { name: 'AMEN', durationSec: 2, bars: 1, originalTempo: 120, id: audio },
  slices: chopEqual(2, 4).map((s) => ({ ...s, kind: 's' as const })),
})
const hex = (c: string) => c.repeat(64)
const rec = (id: string, name: string): BassRecord => ({
  id,
  name,
  home: 33,
  fine: 0,
  last: { grit: 0.2, filter: 1, tail: 0.5, glide: 0, loop: false },
  addedAt: 1,
})
const bytes = (n: number) => new Uint8Array([n, n, n]).buffer

const backends: [string, () => Promise<ProjectStore>][] = [
  ['memory', async () => memoryStore()],
  [
    'indexeddb',
    async () => {
      globalThis.indexedDB = new IDBFactory()
      return idbStore()
    },
  ],
]

describe.each(backends)('%s store', (_name, make) => {
  test('a saved song lists and loads back', async () => {
    const store = await make()
    await store.save('p1', withBreak('One', 'a1'))
    expect((await store.list()).map((m) => m.name)).toEqual(['One'])
    expect(await store.load('p1')).toEqual(withBreak('One', 'a1'))
    expect(await store.load('nope')).toBeNull()
  })

  test('the list is newest first', async () => {
    const store = await make()
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1000)
    await store.save('old', createSong('Old'))
    now.mockReturnValue(2000)
    await store.save('new', createSong('New'))
    now.mockRestore()
    expect((await store.list()).map((m) => [m.id, m.updatedAt])).toEqual([['new', 2000], ['old', 1000]])
  })

  test('removing a project keeps audio another project still uses', async () => {
    const store = await make()
    await store.putAudio('a1', bytes(1), 'audio/wav')
    await store.putAudio('a2', bytes(2), 'audio/wav')
    await store.save('p1', withBreak('One', 'a1'))
    await store.save('p2', withBreak('Two', 'a1'))
    await store.save('p3', withBreak('Three', 'a2'))
    await store.remove('p1')
    expect(await store.getAudio('a1')).not.toBeNull()
    await store.remove('p3')
    expect(await store.getAudio('a2')).toBeNull()
    expect(new Uint8Array((await store.getAudio('a1'))!.bytes)).toEqual(new Uint8Array([1, 1, 1]))
  })

  test('library round trip', async () => {
    const store = await make()
    await store.putAudio(hex('1'), bytes(1), 'audio/wav')
    await store.putAudio(hex('2'), bytes(2), 'audio/wav')
    await store.putBassSound(rec(hex('2'), 'Zed'))
    await store.putBassSound(rec(hex('1'), 'Amen sub'))
    expect((await store.listBassSounds()).map((r) => r.name)).toEqual(['Amen sub', 'Zed'])
    await store.removeBassSound(hex('1'))
    expect((await store.listBassSounds()).map((r) => r.id)).toEqual([hex('2')])
    expect(await store.getAudio(hex('1'))).toBeNull()
    expect(await store.getAudio(hex('2'))).not.toBeNull()
  })

  test('project delete keeps audio the library uses', async () => {
    const store = await make()
    await store.putAudio(hex('7'), bytes(7), 'audio/wav')
    await store.putBassSound(rec(hex('7'), 'Sub'))
    await store.save('p1', withBreak('One', hex('7')))
    await store.remove('p1')
    expect(new Uint8Array((await store.getAudio(hex('7')))!.bytes)).toEqual(new Uint8Array([7, 7, 7]))
  })

  test('removeBassSound keeps audio a project break uses', async () => {
    const store = await make()
    await store.putAudio(hex('7'), bytes(7), 'audio/wav')
    await store.putBassSound(rec(hex('7'), 'Sub'))
    await store.save('p1', withBreak('One', hex('7')))
    await store.removeBassSound(hex('7'))
    expect(await store.listBassSounds()).toEqual([])
    expect(await store.getAudio(hex('7'))).not.toBeNull()
  })

  test('remembers the last opened project', async () => {
    const store = await make()
    expect(await store.getLast()).toBeNull()
    await store.setLast('p9')
    expect(await store.getLast()).toBe('p9')
  })

  test('a stored song is checked on the way out', async () => {
    const store = await make()
    await store.save('p1', { ...createSong('Bad'), tempo: Number.NaN } as Song)
    expect((await store.load('p1'))!.tempo).toBe(170)
  })
})

test('idbStore refuses when the browser has no IndexedDB', async () => {
  const saved = globalThis.indexedDB
  // @ts-expect-error simulating a browser without it
  delete globalThis.indexedDB
  try {
    await expect(idbStore()).rejects.toThrow()
  } finally {
    globalThis.indexedDB = saved
  }
})

test('keeps v1 projects and audio when upgrading to v2', async () => {
  globalThis.indexedDB = new IDBFactory()
  const v1 = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('junglist-machine', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' })
      req.result.createObjectStore('audio')
      req.result.createObjectStore('meta')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const tx = v1.transaction(['projects', 'audio'], 'readwrite')
  tx.objectStore('projects').put({ id: 'p1', name: 'Old', updatedAt: 5, song: withBreak('Old', 'a1') })
  tx.objectStore('audio').put({ bytes: bytes(3), type: 'audio/wav' }, 'a1')
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  v1.close()

  const store = await idbStore()
  expect((await store.list()).map((m) => m.name)).toEqual(['Old'])
  expect(new Uint8Array((await store.getAudio('a1'))!.bytes)).toEqual(new Uint8Array([3, 3, 3]))
  expect(await store.listBassSounds()).toEqual([])
})

test('an open store never blocks a later upgrade', async () => {
  globalThis.indexedDB = new IDBFactory()
  await idbStore()
  const outcome = await new Promise<string>((resolve) => {
    const req = indexedDB.open('junglist-machine', 99)
    req.onblocked = () => resolve('blocked')
    req.onsuccess = () => {
      req.result.close()
      resolve('opened')
    }
    req.onerror = () => resolve('error')
  })
  expect(outcome).toBe('opened')
})
