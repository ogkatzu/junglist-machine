import { audioId, sanitizeBassTuning, sanitizeSong } from '../model/sanitize'
import type { Song } from '../model/song'

/** A project file that cannot be opened; the message is shown to the user as is. */
export class ProjectFileError extends Error {}

const FORMAT = 'junglist-project'
const MAX_CHARS = 80 * 1024 * 1024
const CHUNK = 0x8000

function toBase64(bytes: ArrayBuffer): string {
  const u8 = new Uint8Array(bytes)
  let bin = ''
  // in chunks: one huge fromCharCode call would overflow the call stack
  for (let i = 0; i < u8.length; i += CHUNK) bin += String.fromCharCode(...u8.subarray(i, i + CHUNK))
  return btoa(bin)
}

function fromBase64(text: string): ArrayBuffer {
  const bin = atob(text)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return u8.buffer
}

/** The bass sample a song plays, as it travels in a project file. */
export interface FileBassSample {
  name: string
  home: number
  fine: number
  bytes: ArrayBuffer
  type: string
}

/** One .jungle file: the song plus the original break file (and its bass sample, if any), so it opens on any computer. */
export function encodeProject(song: Song, audio: { bytes: ArrayBuffer; type: string } | null, bassSample?: FileBassSample | null): string {
  return JSON.stringify({
    format: FORMAT,
    version: 1,
    song,
    audio: audio ? { type: audio.type, base64: toBase64(audio.bytes) } : null,
    ...(bassSample
      ? { bassSample: { name: bassSample.name, home: bassSample.home, fine: bassSample.fine, type: bassSample.type, base64: toBase64(bassSample.bytes) } }
      : {}),
  })
}

/** The bass sample of a file, or null when it is absent or damaged: a bad sample never stops the song opening. */
async function readBassSample(raw: unknown): Promise<(FileBassSample & { id: string }) | null> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const b = raw as Record<string, unknown>
  if (typeof b.base64 !== 'string') return null
  let bytes: ArrayBuffer
  try {
    bytes = fromBase64(b.base64)
  } catch {
    return null
  }
  const { name, home, fine } = sanitizeBassTuning(b)
  return { id: await audioId(bytes), name: name || 'BASS SAMPLE', home, fine, bytes, type: typeof b.type === 'string' ? b.type : 'audio/wav' }
}

/** Reads a .jungle file. The song is checked, and the break's id is worked out again from its bytes. */
export async function decodeProject(text: string): Promise<{
  song: Song
  audio: { id: string; bytes: ArrayBuffer; type: string } | null
  bassSample: (FileBassSample & { id: string }) | null
}> {
  if (text.length > MAX_CHARS) throw new ProjectFileError('That project file is too big.')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectFileError("That isn't a Junglist Machine project file.")
  }
  const d = data as { format?: unknown; version?: unknown; song?: unknown; audio?: unknown; bassSample?: unknown }
  if (typeof data !== 'object' || data === null || d.format !== FORMAT || d.version !== 1) {
    throw new ProjectFileError("That isn't a Junglist Machine project file.")
  }
  const parsed = sanitizeSong(d.song)
  if (!parsed) throw new ProjectFileError('That project file is damaged and cannot be opened.')
  const bassSample = await readBassSample(d.bassSample)
  const song: Song = bassSample ? { ...parsed, bass: { ...parsed.bass, sound: { ...parsed.bass.sound, id: bassSample.id } } } : parsed
  const a = d.audio as { type?: unknown; base64?: unknown } | null | undefined
  if (!a || !song.break) return { song, audio: null, bassSample }
  if (typeof a.base64 !== 'string') throw new ProjectFileError('The break audio in that project file is damaged.')
  let bytes: ArrayBuffer
  try {
    bytes = fromBase64(a.base64)
  } catch {
    throw new ProjectFileError('The break audio in that project file is damaged.')
  }
  const id = await audioId(bytes)
  return { song: { ...song, break: { ...song.break, id } }, audio: { id, bytes, type: typeof a.type === 'string' ? a.type : 'audio/wav' }, bassSample }
}
