import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { SAMPLE_START, SUB_808, SUB_808_START } from './model/bass'
import { createSong, type Song } from './model/song'
import { audioId } from './model/sanitize'
import { decodeProject, encodeProject } from './storage/projectFile'
import { memoryStore, type ProjectStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'

const fake = vi.hoisted(() => ({
  decode: vi.fn(),
  play: vi.fn(async () => {}),
  stop: vi.fn(),
  setSong: vi.fn(),
  setBassSample: vi.fn(),
  tune: vi.fn(async () => {}),
  auditionBass: vi.fn(async () => {}),
  render: vi.fn(),
  download: vi.fn(),
}))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: fake.play,
    stop: fake.stop,
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: fake.setSong,
    audition: vi.fn(async () => {}),
    auditionBass: fake.auditionBass,
    setBassSample: fake.setBassSample,
    tune: fake.tune,
    onStep: () => () => {},
    decode: fake.decode,
    setMode: vi.fn(),
    onEnd: () => () => {},
  }),
}))
vi.mock('./audio/render', () => ({ renderWav: fake.render }))
vi.mock('./ui/download', async (orig) => ({ ...(await orig<typeof import('./ui/download')>()), downloadBlob: fake.download }))

beforeEach(() => {
  for (const f of Object.values(fake)) f.mockClear()
  fake.render.mockReset()
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(4410)))
})

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const lastSong = (): Song => fake.setSong.mock.calls.at(-1)![0] as Song
const lines = () => [...document.querySelectorAll('.soundlines button')]
const lit = () => document.querySelector('.soundlines button[aria-pressed="true"]')?.getAttribute('aria-label')
const file = (name: string, byte: number) => new File([new Uint8Array([byte, byte, byte])], name, { type: 'audio/wav' })

async function onBass(store: ProjectStore = memoryStore()) {
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(fake.setSong).toHaveBeenCalled())
  press('BASS')
  return store
}

async function loadFiles(...files: File[]) {
  await act(async () => fireEvent.change(screen.getByLabelText('Choose bass sound files'), { target: { files } }))
}

function nudge(name: string, key: 'ArrowUp' | 'ArrowDown') {
  const f = screen.getByRole('slider', { name })
  fireEvent.keyDown(f, { key })
  fireEvent.keyUp(f, { key })
}

test('LOAD adds the files to the list and lights the last one loaded', async () => {
  await onBass()
  await loadFiles(file('Zulu Bass.wav', 1), file('Alpha Sub - 4A.wav', 2))
  await waitFor(() => expect(lines()).toHaveLength(3))
  expect(lines().map((b) => b.getAttribute('aria-label'))).toEqual(['808 SUB', 'ALPHA SUB', 'ZULU BASS'])
  expect(lit()).toBe('ALPHA SUB')
  expect(lastSong().bass.sound).toEqual({ id: await audioId(new Uint8Array([2, 2, 2]).buffer), ...SAMPLE_START })
  expect(screen.getByText('BASS VOICE · ALPHA SUB')).toBeInTheDocument()
})

test('a file that is not a sound is skipped, with a line saying so', async () => {
  await onBass()
  fake.decode.mockRejectedValueOnce(new Error('not audio'))
  await loadFiles(file('junk.wav', 3))
  expect(await screen.findByText('1 FILE SKIPPED: NOT A SOUND OR TOO LONG')).toBeInTheDocument()
  expect(lines()).toHaveLength(1)
  press('UP')
  expect(screen.queryByText('1 FILE SKIPPED: NOT A SOUND OR TOO LONG')).toBeNull()
})

test('a sample keeps its fader moves when you pick 808 SUB and come back', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 4))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  nudge('GRIT', 'ArrowUp')
  expect(lastSong().bass.sound.grit).toBe(0.13)
  press('808 SUB')
  expect(lastSong().bass.sound).toEqual({ id: SUB_808, ...SUB_808_START })
  press('DRED BASS')
  await waitFor(() => expect(lastSong().bass.sound.grit).toBe(0.13))
})

test('undo writes the restored values to last', async () => {
  const store = await onBass()
  await loadFiles(file('Dred Bass.wav', 5))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  nudge('TAIL', 'ArrowUp')
  await waitFor(async () => expect((await store.listBassSounds())[0].last.tail).toBe(0.67))
  press('UNDO')
  expect(lastSong().bass.sound.tail).toBe(0.66)
  await waitFor(async () => expect((await store.listBassSounds())[0].last.tail).toBe(0.66))
  press('REDO')
  await waitFor(async () => expect((await store.listBassSounds())[0].last.tail).toBe(0.67))
})

test("a song whose sample is gone shows 808 SUB lit and says so; an edit makes it an 808 SUB song", async () => {
  const store = memoryStore()
  const gone = 'c'.repeat(64)
  const song = createSong('Gone')
  await store.save('p1', { ...song, bass: { ...song.bass, sound: { id: gone, ...SAMPLE_START, grit: 0.5 } } })
  await store.setLast('p1')
  render(<App store={Promise.resolve(store)} />)
  await screen.findByText('GONE ▾')
  press('BASS')
  expect(await screen.findByText("THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB")).toBeInTheDocument()
  expect(lit()).toBe('808 SUB')
  expect(screen.getByRole('slider', { name: 'GRIT' })).toHaveAttribute('aria-valuenow', '31')
  expect(lastSong().bass.sound.id).toBe(gone)
  nudge('GRIT', 'ArrowUp')
  expect(lastSong().bass.sound).toEqual({ id: SUB_808, ...SUB_808_START, grit: 0.32 })
  expect(screen.queryByText("THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB")).toBeNull()
  // one undo step takes it back to the song as it was
  press('UNDO')
  expect(lastSong().bass.sound.id).toBe(gone)
})

test('REMOVE takes the sample off the list after SURE?, and the song keeps its id', async () => {
  const store = await onBass()
  await loadFiles(file('Dred Bass.wav', 6))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  const id = lastSong().bass.sound.id
  press('REMOVE')
  await act(async () => press('SURE?'))
  await waitFor(() => expect(lines()).toHaveLength(1))
  expect(await store.listBassSounds()).toEqual([])
  expect(lastSong().bass.sound.id).toBe(id)
  expect(screen.getByText("THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB")).toBeInTheDocument()
})

test('TUNE starts tuning and START stops it; the engine gets the sample first', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 7))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  const id = lastSong().bass.sound.id
  await act(async () => press('TUNE'))
  await waitFor(() => expect(fake.tune).toHaveBeenCalledWith(true))
  expect(fake.setBassSample).toHaveBeenCalledWith(expect.objectContaining({ id }))
  expect(screen.getByRole('button', { name: 'TUNE' })).toHaveAttribute('aria-pressed', 'true')
  await act(async () => press('Play'))
  expect(fake.tune).toHaveBeenLastCalledWith(false)
  expect(fake.play).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'TUNE' })).toHaveAttribute('aria-pressed', 'false')
})

test('TUNE stops on picking another sound and on leaving the BASS screen', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 8))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  await act(async () => press('TUNE'))
  await waitFor(() => expect(fake.tune).toHaveBeenCalledWith(true))
  press('808 SUB')
  expect(fake.tune).toHaveBeenLastCalledWith(false)
  press('DRED BASS')
  await act(async () => press('TUNE'))
  await waitFor(() => expect(fake.tune).toHaveBeenLastCalledWith(true))
  press('CHOP+GROOVE')
  expect(fake.tune).toHaveBeenLastCalledWith(false)
})

test('LOWER moves the home note, saved in the library', async () => {
  const store = await onBass()
  await loadFiles(file('Dred Bass.wav', 9))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  const home = (await store.listBassSounds())[0].home
  press('LOWER')
  await waitFor(async () => expect((await store.listBassSounds())[0].home).toBe(home - 1))
})

test('RENDER passes the sample to the WAV', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 10))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  const id = lastSong().bass.sound.id
  press('ROLLER')
  press('EXPORT')
  fake.render.mockResolvedValue({ wav: new ArrayBuffer(10), range: { kind: 'pattern', pattern: 'A', bars: 2, seconds: 5.6 }, seconds: 5.7 })
  await act(async () => press('RENDER'))
  await waitFor(() => expect(fake.render).toHaveBeenCalled())
  expect(fake.render.mock.calls[0][2].bassSample).toEqual(expect.objectContaining({ id }))
})

test('EXPORT FILE carries the song\'s sample', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 11))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  fireEvent.click(await screen.findByRole('button', { name: 'EXPORT FILE' }))
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Export file name' }), { key: 'Enter' })
  await waitFor(() => expect(fake.download).toHaveBeenCalled())
  const out = await decodeProject(await (fake.download.mock.calls[0][0] as Blob).text())
  expect(out.bassSample).toMatchObject({ name: 'DRED BASS', id: lastSong().bass.sound.id })
  expect(new Uint8Array(out.bassSample!.bytes)).toEqual(new Uint8Array([11, 11, 11]))
})

test('IMPORT FILE adds the file\'s sample to the list', async () => {
  const store = await onBass()
  const song = createSong('Friend')
  const bytes = new Uint8Array([12, 12, 12]).buffer
  const id = await audioId(bytes)
  const jungle = encodeProject({ ...song, bass: { ...song.bass, sound: { id, ...SAMPLE_START } } }, null, { name: 'WOBBLE', home: 40, fine: 10, bytes, type: 'audio/wav' })
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  fireEvent.change(await screen.findByLabelText('Choose a project file'), { target: { files: [new File([jungle], 'friend.jungle')] } })
  await screen.findByText('FRIEND ▾')
  await waitFor(() => expect(lit()).toBe('WOBBLE'))
  expect((await store.listBassSounds())[0]).toMatchObject({ id, name: 'WOBBLE', home: 40, fine: 10 })
  expect(screen.queryByText("THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB")).toBeNull()
})

test('TUNE while the song plays stops the song first', async () => {
  await onBass()
  await loadFiles(file('Dred Bass.wav', 13))
  await waitFor(() => expect(lit()).toBe('DRED BASS'))
  await act(async () => press('Play'))
  expect(fake.play).toHaveBeenCalled()
  await act(async () => press('TUNE'))
  expect(fake.stop).toHaveBeenCalled()
  await waitFor(() => expect(fake.tune).toHaveBeenCalledWith(true))
  expect(fake.stop.mock.invocationCallOrder[0]).toBeLessThan(fake.tune.mock.invocationCallOrder.at(-1)!)
})
