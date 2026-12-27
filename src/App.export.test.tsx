import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { memoryStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'
import type { Song } from './model/song'

const fake = vi.hoisted(() => ({
  decode: vi.fn(),
  stop: vi.fn(),
  render: vi.fn(),
  download: vi.fn(),
}))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {}),
    stop: fake.stop,
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    auditionBass: vi.fn(async () => {}),
    setBassSample: vi.fn(),
    tune: vi.fn(async () => {}),
    onStep: () => () => {},
    decode: fake.decode,
    setMode: vi.fn(),
    onEnd: () => () => {},
  }),
}))
vi.mock('./audio/render', () => ({ renderWav: fake.render }))
vi.mock('./ui/download', async (orig) => ({ ...(await orig<typeof import('./ui/download')>()), downloadBlob: fake.download }))

/** a render the test finishes by hand */
function pendingRender() {
  let finish!: (v: unknown) => void
  let fail!: (e: Error) => void
  fake.render.mockImplementation(
    (_song: Song, _buf: AudioBuffer, opts: { signal: AbortSignal }) =>
      new Promise((resolve, reject) => {
        finish = resolve
        fail = reject
        opts.signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))
      }),
  )
  const done = { wav: new ArrayBuffer(1000), range: { kind: 'pattern', pattern: 'A', bars: 2, seconds: 5.6 }, seconds: 5.7 }
  return { finish: () => act(async () => finish(done)), fail: (m: string) => act(async () => fail(new Error(m))) }
}

beforeEach(() => {
  fake.stop.mockClear()
  fake.render.mockReset()
  fake.download.mockClear()
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})

const stage = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const renderKey = () => screen.getByRole('button', { name: 'RENDER' })

async function withBreak() {
  render(<App store={Promise.resolve(memoryStore())} />)
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
}

test('EXPORT is a live stage key that swaps in the export screen and stops playback', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  stage('EXPORT')
  expect(fake.stop).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'EXPORT' })).toHaveAttribute('aria-pressed', 'true')
  expect(renderKey()).toBeEnabled()
  expect(screen.queryByRole('button', { name: /^Step 1:/ })).not.toBeInTheDocument()
})

test('RENDER renders the song as it was at the press and downloads <project name>.wav', async () => {
  await withBreak()
  stage('EXPORT')
  const r = pendingRender()
  fireEvent.click(renderKey())
  const snapshot = fake.render.mock.calls[0][0] as Song
  const tempo = snapshot.tempo
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(fake.render).toHaveBeenCalledTimes(1)
  expect(snapshot.tempo).toBe(tempo)
  expect(renderKey()).toBeDisabled()
  await r.finish()
  expect(fake.download).toHaveBeenCalledWith(expect.any(Blob), 'Untitled.wav')
  expect(screen.getByText(/^UNTITLED\.WAV · PATTERN · 0:06 · /)).toBeInTheDocument()
  expect(renderKey()).toBeEnabled()
})

test('leaving the export screen mid-render still downloads', async () => {
  await withBreak()
  stage('EXPORT')
  const r = pendingRender()
  fireEvent.click(renderKey())
  stage('ARRANGE')
  await r.finish()
  expect(fake.download).toHaveBeenCalledTimes(1)
})

test('opening another project mid-render cancels it: no download', async () => {
  await withBreak()
  stage('EXPORT')
  pendingRender()
  fireEvent.click(renderKey())
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  fireEvent.click(screen.getByRole('button', { name: 'NEW' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Projects: UNTITLED' })).toBeInTheDocument())
  await act(async () => {})
  expect((fake.render.mock.calls[0][2] as { signal: AbortSignal }).signal.aborted).toBe(true)
  expect(fake.download).not.toHaveBeenCalled()
})

test('a failed render says so and RENDER works again', async () => {
  await withBreak()
  stage('EXPORT')
  const r = pendingRender()
  fireEvent.click(renderKey())
  await r.fail('out of memory')
  expect(screen.getByText("Couldn't render: out of memory")).toBeInTheDocument()
  expect(renderKey()).toBeEnabled()
  expect(fake.download).not.toHaveBeenCalled()
})

test('the typed file name survives a view switch and resets when the project is renamed', async () => {
  await withBreak()
  stage('EXPORT')
  fireEvent.change(screen.getByRole('textbox', { name: 'File name' }), { target: { value: 'Dub' } })
  stage('ARRANGE')
  stage('EXPORT')
  expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('Dub')
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  fireEvent.click(screen.getByRole('button', { name: 'RENAME' }))
  const box = screen.getByRole('textbox', { name: 'Project name' })
  fireEvent.change(box, { target: { value: 'Rinse' } })
  fireEvent.keyDown(box, { key: 'Enter' })
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Projects' }), { key: 'Escape' })
  expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('Rinse')
})

test('after a project switch, RENDER waits until the cancelled render has really finished', async () => {
  await withBreak()
  stage('EXPORT')
  let finish!: () => void
  // like a real offline render: abort can't stop it, it only gives up once it's done
  fake.render.mockImplementation(
    (_s: Song, _b: AudioBuffer, opts: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        finish = () => reject(opts.signal.aborted ? new DOMException('x', 'AbortError') : new Error('?'))
      }),
  )
  fireEvent.click(renderKey())
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  fireEvent.click(screen.getByRole('button', { name: 'NEW' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument())
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([3])], 'b.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
  stage('EXPORT')
  expect(renderKey()).toBeDisabled()
  await act(async () => finish())
  expect(renderKey()).toBeEnabled()
  expect(fake.download).not.toHaveBeenCalled()
  expect(screen.queryByText(/Couldn't render/)).not.toBeInTheDocument()
})
