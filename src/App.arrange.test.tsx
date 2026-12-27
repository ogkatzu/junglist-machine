import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { memoryStore, type ProjectStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'

const fake = vi.hoisted(() => ({
  decode: vi.fn(),
  play: vi.fn(async () => {}),
  stop: vi.fn(),
  setMode: vi.fn(),
  calls: [] as string[],
  onEnd: null as null | (() => void),
}))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {
      fake.calls.push('play')
      await fake.play()
    }),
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
    setMode: vi.fn((m: string) => {
      fake.calls.push(`mode:${m}`)
      fake.setMode(m)
    }),
    onEnd: (cb: () => void) => {
      fake.onEnd = cb
      return () => {}
    },
  }),
}))

beforeEach(() => {
  fake.play.mockClear()
  fake.stop.mockClear()
  fake.setMode.mockClear()
  fake.calls.length = 0
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})

const HELP = 'Paint some bars with A, B or C first.'
const stage = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const slot = (bar: number) => screen.getByRole('button', { name: new RegExp(`^Bar ${bar}: `) })
const paint = (bar: number) => {
  fireEvent.pointerDown(slot(bar))
  fireEvent.pointerUp(window)
}

async function withBreak(store?: ProjectStore) {
  render(<App store={store ? Promise.resolve(store) : undefined} />)
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
}

test('ARRANGE swaps the steps for the arrangement, CHOP+GROOVE swaps back', async () => {
  await withBreak()
  stage('ARRANGE')
  expect(screen.getAllByRole('button', { name: /^Bar \d+: / })).toHaveLength(128)
  expect(screen.queryByRole('button', { name: /^Step 1:/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ARRANGE' })).toHaveAttribute('aria-pressed', 'true')
  stage('CHOP+GROOVE')
  expect(screen.getByRole('button', { name: /^Step 1:/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Bar 1: / })).not.toBeInTheDocument()
})

test('switching views while playing stops', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  stage('ARRANGE')
  expect(fake.stop).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'false')
})

test('START with nothing painted does nothing and says why', async () => {
  await withBreak()
  stage('ARRANGE')
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(fake.play).not.toHaveBeenCalled()
  expect(screen.getByText(HELP)).toBeInTheDocument()
  paint(1)
  expect(screen.queryByText(HELP)).not.toBeInTheDocument()
})

test('START plays the song in ARRANGE and the pattern in CHOP+GROOVE', async () => {
  await withBreak()
  stage('ARRANGE')
  paint(1)
  expect(slot(1)).toHaveAccessibleName('Bar 1: A1')
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(fake.calls).toEqual(['mode:song', 'play'])
  stage('CHOP+GROOVE')
  fake.calls.length = 0
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(fake.calls).toEqual(['mode:pattern', 'play'])
})

test('the end of the song stops playback', async () => {
  await withBreak()
  stage('ARRANGE')
  paint(1)
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  act(() => fake.onEnd!())
  expect(fake.stop).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'false')
})

test('in ARRANGE the step keys do nothing; Space still plays', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: /^Step 1:/ }))
  const before = screen.getByRole('button', { name: /^Step 1:/ }).getAttribute('aria-label')
  stage('ARRANGE')
  paint(1)
  fireEvent.keyDown(document.body, { key: 'Delete' })
  fireEvent.keyDown(document.body, { key: 'm', code: 'KeyM' })
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
  expect(fake.play).toHaveBeenCalled()
  stage('CHOP+GROOVE')
  expect(screen.getByRole('button', { name: /^Step 1:/ }).getAttribute('aria-label')).toBe(before)
})

test('the arrangement is saved and comes back', async () => {
  const store = memoryStore()
  await withBreak(store)
  stage('ARRANGE')
  paint(5)
  await waitFor(async () => {
    const [m] = await store.list()
    expect((await store.load(m.id))!.arrangement.slots[4]).toEqual({ pattern: 'A', bar: 0 })
  }, { timeout: 2500 })
})

describe('bass lane in ARRANGE', () => {
  const bassSlot = (bar: number) => screen.getByRole('button', { name: new RegExp(`^Bass bar ${bar}: `) })
  const paintBass = (bar: number) => {
    fireEvent.pointerDown(bassSlot(bar))
    fireEvent.pointerUp(window)
  }

  test('painting the BASS row leaves the break row empty', async () => {
    await withBreak()
    stage('ARRANGE')
    paintBass(1)
    expect(bassSlot(1)).toHaveAccessibleName('Bass bar 1: A1')
    expect(slot(1)).toHaveAccessibleName('Bar 1: empty')
  })

  test('MUTE on BASS lights; SOLO on BREAK lights', async () => {
    await withBreak()
    stage('ARRANGE')
    fireEvent.click(screen.getByRole('button', { name: 'Mute BASS' }))
    expect(screen.getByRole('button', { name: 'Mute BASS' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Solo BREAK' }))
    expect(screen.getByRole('button', { name: 'Solo BREAK' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('START with only bass bars painted plays the song', async () => {
    await withBreak()
    stage('ARRANGE')
    paintBass(1)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.queryByText(HELP)).not.toBeInTheDocument()
    expect(fake.calls).toEqual(['mode:song', 'play'])
  })

  test('with the BASS lane active, PATTERN picks the bass pattern', async () => {
    await withBreak()
    stage('ARRANGE')
    fireEvent.click(screen.getByRole('button', { name: 'BASS lane' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pattern C' }))
    paintBass(5)
    expect(bassSlot(5)).toHaveAccessibleName('Bass bar 5: C1')
    expect(screen.queryByRole('button', { name: 'VARY' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'BREAK lane' }))
    expect(screen.getByRole('button', { name: 'Pattern A' })).toHaveAttribute('aria-pressed', 'true')
  })
})
