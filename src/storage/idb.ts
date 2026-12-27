import { sortRecords, type BassRecord } from '../model/bassLibrary'
import { sanitizeBassRecord, sanitizeSong } from '../model/sanitize'
import { byNewest, unusedAudio, type ProjectStore, type StoredAudio, type StoredProject } from './store'

const DB_NAME = 'junglist-machine'
const DB_VERSION = 2
const LAST = 'last'

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('storage write aborted'))
  })

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('this browser has no IndexedDB'))
  const req = indexedDB.open(DB_NAME, DB_VERSION)
  req.onupgradeneeded = () => {
    const db = req.result
    if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' })
    if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio')
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
    if (!db.objectStoreNames.contains('bassSounds')) db.createObjectStore('bassSounds', { keyPath: 'id' })
  }
  return done(req)
}

/** Projects and break audio in the browser's IndexedDB. Rejects when the browser refuses storage. */
export async function idbStore(): Promise<ProjectStore> {
  const db = await open()
  // a newer tab upgrading the database must never be blocked by this one
  db.onversionchange = () => db.close()
  const store = (name: string, mode: IDBTransactionMode = 'readonly') => db.transaction(name, mode).objectStore(name)
  return {
    async list() {
      const all = await done(store('projects').getAll() as IDBRequest<StoredProject[]>)
      return all.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })).sort(byNewest)
    },
    async load(id) {
      const p = await done(store('projects').get(id) as IDBRequest<StoredProject | undefined>)
      return p ? sanitizeSong(p.song) : null
    },
    async save(id, song) {
      const tx = db.transaction('projects', 'readwrite')
      tx.objectStore('projects').put({ id, name: song.name, updatedAt: Date.now(), song } satisfies StoredProject)
      await finished(tx)
    },
    async remove(id) {
      const tx = db.transaction(['projects', 'audio', 'bassSounds'], 'readwrite')
      const projects = tx.objectStore('projects')
      const audio = tx.objectStore('audio')
      projects.delete(id)
      const rest = (await done(projects.getAll())) as StoredProject[]
      const keys = (await done(audio.getAllKeys())) as string[]
      const libraryIds = (await done(tx.objectStore('bassSounds').getAllKeys())) as string[]
      for (const a of unusedAudio(keys, rest, libraryIds)) audio.delete(a)
      await finished(tx)
    },
    async putAudio(id, bytes, type) {
      const tx = db.transaction('audio', 'readwrite')
      tx.objectStore('audio').put({ bytes, type } satisfies StoredAudio, id)
      await finished(tx)
    },
    async getAudio(id) {
      return ((await done(store('audio').get(id))) as StoredAudio | undefined) ?? null
    },
    async getLast() {
      return ((await done(store('meta').get(LAST))) as string | undefined) ?? null
    },
    async setLast(id) {
      const tx = db.transaction('meta', 'readwrite')
      tx.objectStore('meta').put(id, LAST)
      await finished(tx)
    },
    async listBassSounds() {
      const all = (await done(store('bassSounds').getAll())) as unknown[]
      return sortRecords(all.map(sanitizeBassRecord).filter((r): r is BassRecord => r !== null))
    },
    async putBassSound(r) {
      const tx = db.transaction('bassSounds', 'readwrite')
      tx.objectStore('bassSounds').put(r)
      await finished(tx)
    },
    async removeBassSound(id) {
      const tx = db.transaction(['projects', 'audio', 'bassSounds'], 'readwrite')
      tx.objectStore('bassSounds').delete(id)
      const projects = (await done(tx.objectStore('projects').getAll())) as StoredProject[]
      if (!projects.some((p) => p.song.break?.id === id)) tx.objectStore('audio').delete(id)
      await finished(tx)
    },
  }
}
