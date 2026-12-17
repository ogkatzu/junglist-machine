import { chopEqual } from '../model/breakInfo'
import { audioId } from '../model/sanitize'
import { createSong, type Song } from '../model/song'
import { decodeProject, encodeProject, ProjectFileError } from './projectFile'

const song = (): Song => ({
  ...createSong('My Tune'),
  break: { name: 'AMEN', durationSec: 2, bars: 1, originalTempo: 120, id: 'stale' },
  slices: chopEqual(2, 4).map((s) => ({ ...s, kind: 's' as const })),
})
const audio = () => ({ bytes: new Uint8Array(Array.from({ length: 300000 }, (_, i) => i % 251)).buffer, type: 'audio/wav' })

test('a project file round-trips the song and its break audio', async () => {
  const a = audio()
  const out = await decodeProject(encodeProject(song(), a))
  const id = await audioId(a.bytes)
  expect(out.song).toEqual({ ...song(), break: { ...song().break!, id } })
  expect(out.audio!.id).toBe(id)
  expect(out.audio!.type).toBe('audio/wav')
  expect(new Uint8Array(out.audio!.bytes)).toEqual(new Uint8Array(a.bytes))
})

test('a project with no break has no audio', async () => {
  const out = await decodeProject(encodeProject(createSong('Empty'), null))
  expect(out.audio).toBeNull()
  expect(out.song.name).toBe('Empty')
})

test.each([
  ['not JSON', 'hello'],
  ['another kind of file', JSON.stringify({ format: 'something-else', version: 1 })],
  ['a song that makes no sense', JSON.stringify({ format: 'junglist-project', version: 1, song: { version: 9 }, audio: null })],
  ['broken audio', JSON.stringify({ format: 'junglist-project', version: 1, song: song(), audio: { type: 'audio/wav', base64: '%%%' } })],
])('%s is refused in plain words', async (_what, text) => {
  await expect(decodeProject(text)).rejects.toBeInstanceOf(ProjectFileError)
  await expect(decodeProject(text)).rejects.toThrow(/project file/i)
})

test('a file over 80 MB is refused without reading it', async () => {
  const huge = { length: 81 * 1024 * 1024 } as string
  await expect(decodeProject(huge)).rejects.toThrow('That project file is too big.')
})
