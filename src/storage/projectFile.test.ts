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

describe('bass sample in a project file', () => {
  const sample = () => ({ name: 'DRED BASS', home: 36, fine: -20, bytes: new Uint8Array([1, 2, 3, 250, 9]).buffer, type: 'audio/wav' })
  const withSample = async () => {
    const id = await audioId(sample().bytes)
    return { ...song(), bass: { ...song().bass, sound: { ...song().bass.sound, id } } }
  }

  test('round trip keeps bytes, name, home and fine, and the song points at the sample', async () => {
    const s = sample()
    const out = await decodeProject(encodeProject(song(), audio(), s))
    const id = await audioId(s.bytes)
    expect(out.bassSample).toMatchObject({ id, name: 'DRED BASS', home: 36, fine: -20, type: 'audio/wav' })
    expect(new Uint8Array(out.bassSample!.bytes)).toEqual(new Uint8Array(s.bytes))
    expect(out.song.bass.sound.id).toBe(id)
  })

  test('old file without bassSample opens', async () => {
    const out = await decodeProject(encodeProject(song(), audio()))
    expect(out.bassSample).toBeNull()
    expect(out.song.bass).toEqual(song().bass)
  })

  test('damaged bassSample still opens the song', async () => {
    const base = JSON.parse(encodeProject(await withSample(), audio()))
    const id = base.song.bass.sound.id
    for (const bad of [{ name: 'X', home: 36, fine: 0, type: 'audio/wav', base64: '%%%' }, { name: 'X', base64: 5 }, 'junk', 7, []]) {
      const out = await decodeProject(JSON.stringify({ ...base, bassSample: bad }))
      expect(out.bassSample).toBeNull()
      expect(out.song.bass.sound.id).toBe(id)
    }
  })

  test('name, home and fine are cleaned the same way as the library does', async () => {
    const base = JSON.parse(encodeProject(song(), null, sample()))
    base.bassSample = { ...base.bassSample, name: '  ', home: 999, fine: 33, type: 5 }
    const out = await decodeProject(JSON.stringify(base))
    expect(out.bassSample).toMatchObject({ name: 'BASS SAMPLE', home: 60, fine: 30, type: 'audio/wav' })
  })
})
