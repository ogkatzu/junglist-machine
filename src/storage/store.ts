import { sortRecords, type BassRecord } from '../model/bassLibrary'
import { sanitizeBassRecord, sanitizeSong } from '../model/sanitize'
import type { Song } from '../model/song'

export interface ProjectMeta {
  id: string
  name: string
  /** ms since 1970 */
  updatedAt: number
}

export interface StoredAudio {
  bytes: ArrayBuffer
  /** the file's MIME type, e.g. audio/wav */
  type: string
}

/** Where projects and their break audio are kept. Songs come back checked by sanitizeSong. */
export interface ProjectStore {
  /** newest first */
  list(): Promise<ProjectMeta[]>
  load(id: string): Promise<Song | null>
  /** stamps updatedAt with Date.now() */
  save(id: string, song: Song): Promise<void>
  /** also drops break audio that no remaining project uses */
  remove(id: string): Promise<void>
  putAudio(id: string, bytes: ArrayBuffer, type: string): Promise<void>
  getAudio(id: string): Promise<StoredAudio | null>
  getLast(): Promise<string | null>
  setLast(id: string): Promise<void>
  /** the bass library, checked by sanitizeBassRecord and sorted A–Z */
  listBassSounds(): Promise<BassRecord[]>
  putBassSound(r: BassRecord): Promise<void>
  /** deletes the record and its audio, unless a project's break uses that audio */
  removeBassSound(id: string): Promise<void>
}

export interface StoredProject extends ProjectMeta {
  song: Song
}

export const newProjectId = (): string => crypto.randomUUID()

export const byNewest = (a: ProjectMeta, b: ProjectMeta) => b.updatedAt - a.updatedAt

/** Audio ids that no project in `projects` and no library record uses any more. */
export function unusedAudio(audioIds: string[], projects: StoredProject[], libraryIds: string[]): string[] {
  const used = new Set<string | undefined>([...projects.map((p) => p.song.break?.id), ...libraryIds])
  return audioIds.filter((id) => !used.has(id))
}

/** A store that lives only as long as the page: for tests, and as a stand-in when the browser refuses storage. */
export function memoryStore(): ProjectStore {
  const projects = new Map<string, StoredProject>()
  const audio = new Map<string, StoredAudio>()
  const library = new Map<string, BassRecord>()
  let last: string | null = null
  return {
    async list() {
      return [...projects.values()].map(({ id, name, updatedAt }) => ({ id, name, updatedAt })).sort(byNewest)
    },
    async load(id) {
      const p = projects.get(id)
      return p ? sanitizeSong(structuredClone(p.song)) : null
    },
    async save(id, song) {
      projects.set(id, { id, name: song.name, updatedAt: Date.now(), song: structuredClone(song) })
    },
    async remove(id) {
      projects.delete(id)
      for (const a of unusedAudio([...audio.keys()], [...projects.values()], [...library.keys()])) audio.delete(a)
    },
    async putAudio(id, bytes, type) {
      audio.set(id, { bytes: bytes.slice(0), type })
    },
    async getAudio(id) {
      const a = audio.get(id)
      return a ? { bytes: a.bytes.slice(0), type: a.type } : null
    },
    async getLast() {
      return last
    },
    async setLast(id) {
      last = id
    },
    async listBassSounds() {
      return sortRecords([...library.values()].map((r) => sanitizeBassRecord(structuredClone(r))).filter((r): r is BassRecord => r !== null))
    },
    async putBassSound(r) {
      library.set(r.id, structuredClone(r))
    },
    async removeBassSound(id) {
      library.delete(id)
      const inUse = [...projects.values()].some((p) => p.song.break?.id === id)
      if (!inUse) audio.delete(id)
    },
  }
}
