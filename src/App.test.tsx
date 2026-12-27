import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'

const fake = vi.hoisted(() => ({ decode: vi.fn(), play: vi.fn(async () => {}), stop: vi.fn(), onStep: null as null | ((i: number | null) => void) }))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: fake.play,
    stop: fake.stop,
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    auditionBass: vi.fn(async () => {}),
    setBassSample: vi.fn(),
    tune: vi.fn(async () => {}),
    onStep: (cb: (i: number | null) => void) => {
      fake.onStep = cb
      return () => {}
    },
    decode: fake.decode,
    setMode: vi.fn(),
    onEnd: () => () => {},
  }),
}))

import { fakeAudioBuffer } from './test/fakeAudio'

beforeEach(() => {
  fake.play.mockClear()
  fake.stop.mockClear()
})

test('shows the title, a Play key and the tempo at 170', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Junglist Machine' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Tempo' })).getByRole('img', { name: '170.0' })).toBeInTheDocument()
})

test('Space after clicking Play stops exactly once', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Play' }))
  await user.keyboard(' ')
  expect(fake.play).toHaveBeenCalledTimes(1)
  expect(fake.stop).toHaveBeenCalledTimes(1)
})

test('if audio refuses to start, Play is no longer lit', async () => {
  const user = userEvent.setup()
  fake.play.mockRejectedValueOnce(new Error('not allowed'))
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Play' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'false'))
})

test('Cmd+Z undoes a tempo change', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(within(screen.getByRole('group', { name: 'Tempo' })).getByRole('img', { name: '171.0' })).toBeInTheDocument()
  fireEvent.keyDown(document.body, { key: 'z', metaKey: true })
  expect(within(screen.getByRole('group', { name: 'Tempo' })).getByRole('img', { name: '170.0' })).toBeInTheDocument()
})

test('after loading a break, picking a step then a slice puts that slice on the step', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App />)
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  const second = await screen.findByRole('button', { name: /^Step 2: empty/ })
  await user.click(second)
  expect(screen.getByText(/STEP 1\.2/)).toBeInTheDocument()
  const canvas = screen.getByRole('img', { name: 'Break waveform, 16 slices' })
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 200, right: 1600, bottom: 200, x: 0, y: 0, toJSON() {} })
  fireEvent.pointerDown(canvas, { clientX: 550, clientY: 100 })
  fireEvent.pointerUp(canvas, { clientX: 550, clientY: 100 })
  expect(screen.getByRole('button', { name: /^Step 2: slice 06/ })).toBeInTheDocument()
})

test('a failed load shows the error and keeps the break that was loaded', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  fake.decode.mockRejectedValueOnce(new Error('EncodingError'))
  render(<App />)
  const input = screen.getByLabelText('Choose a break file')
  await user.upload(input, new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  const label = () => document.querySelector('.clabel b')?.textContent
  await waitFor(() => expect(label()).toBe('AMEN'))
  await user.upload(input, new File(['x'], 'notes.txt', { type: 'audio/wav' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("That file isn't audio we can read")
  expect(label()).toBe('AMEN')
})

test('while playing, a bar you pick stays in view', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App />)
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('button', { name: /^Step 2: empty/ })
  await user.click(screen.getByRole('button', { name: 'Play' }))
  act(() => fake.onStep?.(3))
  await user.click(screen.getByRole('button', { name: 'Bar 2' }))
  act(() => fake.onStep?.(4))
  expect(screen.getByRole('button', { name: 'Bar 2' })).toHaveAttribute('aria-pressed', 'true')
})

test('RESET takes the roll off a step', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  const { container } = render(<App />)
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  await user.click(await screen.findByRole('button', { name: /^Step 1:/ }))
  await user.click(screen.getByRole('button', { name: 'ROLL' }))
  await user.click(screen.getByRole('button', { name: 'ROLL' }))
  const firstTags = () => [...container.querySelectorAll('.steps .step')][0].querySelectorAll('em')
  expect([...firstTags()].map((e) => e.textContent)).toEqual(['×3'])
  await user.click(screen.getByRole('button', { name: 'RESET' }))
  expect(firstTags()).toHaveLength(0)
})

test('picking a groove rewrites the steps, and pressing it again deals a take', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App />)
  expect(screen.getByRole('button', { name: 'Two-step roller' })).toBeDisabled()
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('button', { name: /^Step 1:/ })
  const twoStep = screen.getByRole('button', { name: 'Two-step roller' })
  await user.click(twoStep)
  expect(twoStep).toHaveAttribute('aria-pressed', 'true')
  // two-step: step 2 is a rest, step 5 is the snare
  expect(screen.getByRole('button', { name: /^Step 2: empty/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Step 5: slice/ })).toBeInTheDocument()
  await user.click(twoStep)
  expect(twoStep).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: /^Step 5: slice/ })).toBeInTheDocument()
})

async function loadedApp(durationSec = 7.03) {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(durationSec * 44100))))
  render(<App />)
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('button', { name: /^Step 1: slice/ })
  return user
}

test('the load error clears on eject', async () => {
  const user = await loadedApp()
  fake.decode.mockRejectedValueOnce(new Error('EncodingError'))
  await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'bad.wav', { type: 'audio/wav' }))
  await screen.findByText(/isn't audio/)
  await user.click(screen.getByRole('button', { name: 'EJECT' }))
  expect(screen.queryByText(/isn't audio/)).toBeNull()
})

test('the load error clears by itself after 8 seconds', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const user = await loadedApp()
    fake.decode.mockRejectedValueOnce(new Error('EncodingError'))
    await user.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'bad.wav', { type: 'audio/wav' }))
    await screen.findByText(/isn't audio/)
    act(() => vi.advanceTimersByTime(8000))
    expect(screen.queryByText(/isn't audio/)).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('the picked-slice readout drops a slice that no longer exists', async () => {
  const user = await loadedApp()
  await user.click(screen.getByRole('button', { name: 'Chop into 32' }))
  const canvas = screen.getByRole('img', { name: 'Break waveform, 32 slices' })
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 200, right: 1600, bottom: 200, x: 0, y: 0, toJSON() {} })
  fireEvent.pointerDown(canvas, { clientX: 1590, clientY: 100 })
  fireEvent.pointerUp(canvas, { clientX: 1590, clientY: 100 })
  expect(screen.getByText(/^32 \/ 32/)).toBeInTheDocument()
  fireEvent.keyDown(document.body, { key: 'z', metaKey: true })
  expect(screen.getByText(/^-- \/ 16/)).toBeInTheDocument()
})

test('a pad key hears its slice and puts it on the selected step; keys past the chop do nothing', async () => {
  const user = await loadedApp()
  await user.click(screen.getByRole('button', { name: /^Step 2: / }))
  await user.click(screen.getByRole('button', { name: 'Chop into 8' }))
  const before = screen.getByRole('button', { name: /^Step 2: / }).getAttribute('aria-label')
  fireEvent.keyDown(document.body, { key: 'w', code: 'KeyW' })
  expect(screen.getByRole('button', { name: /^Step 2: / })).toHaveAttribute('aria-label', before)
  fireEvent.keyDown(document.body, { key: '3', code: 'Digit3' })
  expect(screen.getByRole('button', { name: /^Step 2: slice 03/ })).toBeInTheDocument()
})

describe('starter breaks', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('pressing AMEN 165 fetches it and loads it like a dropped file', async () => {
    fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(2.909 * 44100))))
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/wav' } }))
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 165' }))
    await screen.findByRole('img', { name: /Break waveform/ })
    expect(fetchMock).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}breaks/amen-165.wav`)
    expect(screen.getAllByText('AMEN 165').length).toBeGreaterThan(0)
  })

  test('the starter keys rest while one is loading', async () => {
    let release!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (release = r))))
    fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(2.909 * 44100))))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 165' }))
    expect(screen.getByRole('button', { name: 'AMEN 165' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'AMEN 170' })).toBeDisabled()
    release(new Response(new Uint8Array([1]), { status: 200 }))
    await screen.findByRole('img', { name: /Break waveform/ })
  })

  test('a file dropped while a starter loads wins, even if the starter finishes later', async () => {
    let release!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (release = r))))
    fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 165' }))
    await userEvent.upload(screen.getByLabelText('Choose a break file'), new File(['x'], 'mine.wav', { type: 'audio/wav' }))
    await screen.findByRole('img', { name: /Break waveform/ })
    await act(async () => {
      release(new Response(new Uint8Array([1]), { status: 200 }))
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(screen.getAllByText('MINE').length).toBeGreaterThan(0)
    expect(screen.queryByText('AMEN 165')).not.toBeInTheDocument()
  })

  test('a failed fetch says so plainly, and pressing again retries', async () => {
    const fetchMock = vi.fn(async () => new Response('nope', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 170' }))
    expect(await screen.findByText("Couldn't load that break. Check your connection and try again.")).toBeInTheDocument()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 170' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(screen.getByText("Couldn't load that break. Check your connection and try again.")).toBeInTheDocument()
  })
})
