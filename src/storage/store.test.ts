import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { chopEqual } from '../model/breakInfo'
import { createSong, type Song } from '../model/song'
import { idbStore } from './idb'
import { memoryStore, type ProjectStore } from './store'

const withBreak = (name: string, audio: string): Song => ({
  ...createSong(name),
  break: { name: 'AMEN', durationSec: 2, bars: 1, originalTempo: 120, id: audio },
  slices: chopEqual(2, 4).map((s) => ({ ...s, kind: 's' as const })),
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
