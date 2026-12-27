import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { memoryStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'
import type { Song } from './model/song'

const fake = vi.hoisted(() => ({
  decode: vi.fn(),
  play: vi.fn(async () => {}),
  setMode: vi.fn(),
  auditionBass: vi.fn(async () => {}),
  setSong: vi.fn(),
  render: vi.fn(),
  download: vi.fn(),
  onStep: null as null | ((i: number | null, b: number | null) => void),
}))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: fake.play,
    stop: vi.fn(),
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: fake.setSong,
    audition: vi.fn(async () => {}),
    auditionBass: fake.auditionBass,
    setBassSample: vi.fn(),
    tune: vi.fn(async () => {}),
    onStep: (cb: (i: number | null, b: number | null) => void) => {
      fake.onStep = cb
      return () => {}
    },
    decode: fake.decode,
    setMode: fake.setMode,
    onEnd: () => () => {},
  }),
}))
vi.mock('./audio/render', () => ({ renderWav: fake.render }))
vi.mock('./ui/download', async (orig) => ({ ...(await orig<typeof import('./ui/download')>()), downloadBlob: fake.download }))

beforeEach(() => {
  fake.play.mockClear()
  fake.setMode.mockClear()
  fake.auditionBass.mockClear()
  fake.setSong.mockClear()
  fake.render.mockReset()
  fake.download.mockClear()
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const lastSong = (): Song => fake.setSong.mock.calls.at(-1)![0] as Song
const notes = () => screen.queryAllByRole('button', { name: /, steps \d+ to \d+/ })

async function onBass() {
  render(<App store={Promise.resolve(memoryStore())} />)
  await waitFor(() => expect(fake.setSong).toHaveBeenCalled())
  press('BASS')
}

test('the BASS stage key shows the note screen', async () => {
  await onBass()
  expect(screen.getByRole('button', { name: 'BASS' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('group', { name: 'Note screen' })).toBeInTheDocument()
  expect(screen.getByText('A MINOR')).toBeInTheDocument()
})

test('ROLLER writes a bassline; UNDO takes it away', async () => {
  await onBass()
  expect(notes()).toHaveLength(0)
  press('ROLLER')
  expect(notes().length).toBeGreaterThan(0)
  expect(screen.getByRole('button', { name: 'ROLLER' })).toHaveAttribute('aria-pressed', 'true')
  press('UNDO')
  expect(notes()).toHaveLength(0)
})

test('the one SOUND, 808 SUB, is lit, and RESET puts the faders back', async () => {
  await onBass()
  expect(screen.getByRole('button', { name: '808 SUB' })).toHaveAttribute('aria-pressed', 'true')
  const grit = screen.getByRole('slider', { name: 'GRIT' })
  fireEvent.keyDown(grit, { key: 'ArrowUp' })
  fireEvent.keyUp(grit, { key: 'ArrowUp' })
  expect(lastSong().bass.sound.grit).toBe(0.32)
  press('RESET')
  expect(lastSong().bass.sound).toEqual({ id: '808-sub', grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false })
})

test('PATTERN B on the BASS screen picks the bass pattern, not the break pattern', async () => {
  await onBass()
  press('Pattern B')
  expect(lastSong().bass.current).toBe('B')
  expect(lastSong().current).toBe('A')
  press('CHOP+GROOVE')
  expect(screen.getByRole('button', { name: 'Pattern A' })).toHaveAttribute('aria-pressed', 'true')
})

test('BARS on the BASS screen sets the bass pattern length and shows BAR keys', async () => {
  await onBass()
  press('4 bars')
  expect(lastSong().bass.patterns.A.bars).toBe(4)
  expect(lastSong().patterns.A.bars).toBe(2)
  expect(screen.getByRole('button', { name: 'Bar 4' })).toBeInTheDocument()
})

test('clicking a cell places a note and hears it', async () => {
  await onBass()
  press('Step 1, A')
  expect(notes()).toHaveLength(1)
  expect(fake.auditionBass).toHaveBeenCalledWith(0)
})

test('SELECTED NOTE: SLIDE and DELETE act on the selected note', async () => {
  await onBass()
  press('Step 1, A')
  press('Step 2, C')
  press('SLIDE')
  expect(lastSong().bass.patterns.A.notes[1].slide).toBe(true)
  press('DELETE')
  expect(lastSong().bass.patterns.A.notes).toHaveLength(1)
})

test('START with no break plays the bass pattern', async () => {
  await onBass()
  press('ROLLER')
  press('Play')
  expect(fake.setMode).toHaveBeenCalledWith('pattern')
  expect(fake.play).toHaveBeenCalled()
})

test('a bass-only song exports', async () => {
  await onBass()
  press('ROLLER')
  press('EXPORT')
  fake.render.mockResolvedValue({ wav: new ArrayBuffer(10), range: { kind: 'pattern', pattern: 'A', bars: 2, seconds: 5.6 }, seconds: 5.7 })
  const key = screen.getByRole('button', { name: 'RENDER' })
  expect(key).toBeEnabled()
  await act(async () => fireEvent.click(key))
  expect(fake.render).toHaveBeenCalledWith(expect.anything(), null, expect.anything())
  expect(fake.download).toHaveBeenCalled()
})

test('a fader commit is one undoable change', async () => {
  await onBass()
  const tail = screen.getByRole('slider', { name: 'TAIL' })
  fireEvent.keyDown(tail, { key: 'ArrowUp' })
  fireEvent.keyUp(tail, { key: 'ArrowUp' })
  expect(lastSong().bass.sound.tail).toBe(0.42)
  await userEvent.click(screen.getByRole('button', { name: 'UNDO' }))
  expect(lastSong().bass.sound.tail).toBe(0.41)
})

test('while playing the note screen follows the playhead until you press a BAR key', async () => {
  await onBass()
  press('4 bars')
  press('ROLLER')
  press('Play')
  act(() => fake.onStep!(4, 20))
  expect(screen.getByRole('button', { name: 'Bar 2' })).toHaveAttribute('aria-pressed', 'true')
  press('Bar 4')
  act(() => fake.onStep!(9, 41))
  expect(screen.getByRole('button', { name: 'Bar 4' })).toHaveAttribute('aria-pressed', 'true')
  press('Stop')
  press('Play')
  act(() => fake.onStep!(1, 1))
  expect(screen.getByRole('button', { name: 'Bar 1' })).toHaveAttribute('aria-pressed', 'true')
})
