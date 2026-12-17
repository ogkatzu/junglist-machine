import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { chopEqual } from './model/breakInfo'
import { createSong, type Song } from './model/song'
import { emptyPattern, updateStep } from './model/pattern'
import { memoryStore, type ProjectStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'

const fake = vi.hoisted(() => ({ decode: vi.fn(), stop: vi.fn() }))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {}),
    stop: fake.stop,
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    onStep: () => () => {},
    decode: fake.decode,
  }),
}))

const status = () => screen.getByLabelText('Save status')
const tempo = () => screen.getByRole('group', { name: 'Tempo' })

const savedSong = (): Song => ({
  ...createSong('Saved Tune'),
  tempo: 174,
  break: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6, id: 'a1' },
  slices: chopEqual(7.03, 16).map((s, i) => ({ ...s, kind: i === 0 ? 'k' : 's', ...(i === 0 ? { manual: true as const } : {}) })),
  patterns: { A: updateStep(emptyPattern(2), 0, { slice: 0 }), B: emptyPattern(2), C: emptyPattern(2) },
})

beforeEach(() => {
  fake.decode.mockReset()
  fake.stop.mockClear()
})
afterEach(() => vi.useRealTimers())

test('nothing is written until the song differs from a fresh one', async () => {
  const store = memoryStore()
  const save = vi.spyOn(store, 'save')
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  await act(() => new Promise((r) => setTimeout(r, 1200)))
  expect(save).not.toHaveBeenCalled()
})

test('an edit is saved about a second later, SAVING then SAVED', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const store = memoryStore()
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(status()).toHaveTextContent('SAVING')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1100)
  })
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  const [meta] = await store.list()
  expect((await store.load(meta.id))!.tempo).toBe(171)
  expect(await store.getLast()).toBe(meta.id)
})

test('a page being hidden writes the pending edit at once', async () => {
  const store = memoryStore()
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  act(() => {
    window.dispatchEvent(new Event('pagehide'))
  })
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
})

test('on start, the last project opens with its break and slices', async () => {
  const store = memoryStore()
  await store.save('p1', savedSong())
  await store.putAudio('a1', new Uint8Array([1, 2, 3]).buffer, 'audio/wav')
  await store.setLast('p1')
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App store={Promise.resolve(store)} />)
  await screen.findByRole('img', { name: 'Break waveform, 16 slices' })
  expect(screen.getByText('SAVED TUNE')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: '174.0' })).toBeInTheDocument()
  // the saved hand-set drum is kept, not guessed again
  expect(screen.getByRole('button', { name: /^Step 1: slice 01, kick/ })).toBeInTheDocument()
})

test('a store that refuses shows NOT SAVED and the app still works', async () => {
  render(<App store={Promise.reject(new Error('no storage'))} />)
  await waitFor(() => expect(status()).toHaveTextContent('NOT SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(screen.getByRole('img', { name: '171.0' })).toBeInTheDocument()
  expect(tempo()).toBeInTheDocument()
})

test('loading a break keeps its file bytes in the store', async () => {
  const store: ProjectStore = memoryStore()
  const put = vi.spyOn(store, 'putAudio')
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([9, 9])], 'amen.wav', { type: 'audio/wav' }))
  await waitFor(() => expect(put).toHaveBeenCalled())
  const [id, bytes, type] = put.mock.calls[0]
  expect(id).toMatch(/^[0-9a-f]{64}$/)
  expect(new Uint8Array(bytes)).toEqual(new Uint8Array([9, 9]))
  expect(type).toBe('audio/wav')
})
