import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { memoryStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'

const fake = vi.hoisted(() => ({ decode: vi.fn(), play: vi.fn(async () => {}), stop: vi.fn() }))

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
    onStep: () => () => {},
    decode: fake.decode,
    setMode: vi.fn(),
    onEnd: () => () => {},
  }),
}))

beforeEach(() => {
  fake.play.mockClear()
  fake.stop.mockClear()
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})
afterEach(() => localStorage.clear())

async function app() {
  render(<App store={Promise.resolve(memoryStore())} />)
  await screen.findByRole('button', { name: /^Projects: / })
}
async function withBreak() {
  await app()
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
}
const helpKey = () => screen.getByRole('button', { name: 'Help' })
const dialog = () => screen.queryByRole('dialog', { name: 'Help' })
const slash = (target: Element = document.body) => fireEvent.keyDown(target, { key: '?', code: 'Slash', shiftKey: true })

test('HELP key opens the plate and lights its lamp', async () => {
  await app()
  fireEvent.click(helpKey())
  expect(dialog()).toBeInTheDocument()
  expect(helpKey()).toHaveAttribute('aria-pressed', 'true')
})

test('? opens and closes HELP', async () => {
  await app()
  slash()
  expect(dialog()).toBeInTheDocument()
  slash(dialog()!)
  expect(dialog()).not.toBeInTheDocument()
})

test('? in a text field types instead of opening HELP', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: 'EXPORT' }))
  const field = screen.getByLabelText('File name')
  await userEvent.type(field, '?')
  expect(field).toHaveValue('Untitled?')
  expect(dialog()).not.toBeInTheDocument()
})

test('Space toggles playback while HELP is open', async () => {
  await withBreak()
  fireEvent.click(helpKey())
  fireEvent.keyDown(dialog()!, { key: ' ', code: 'Space' })
  expect(fake.play).toHaveBeenCalledTimes(1)
})

test('other shortcuts rest while HELP is open', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: /^Step 1:/ }))
  const before = screen.getByRole('button', { name: /^Step 1:/ }).getAttribute('aria-label')
  fireEvent.click(helpKey())
  fireEvent.keyDown(dialog()!, { key: 'm', code: 'KeyM' })
  fireEvent.keyDown(dialog()!, { key: 'Delete' })
  expect(screen.getByRole('button', { name: /^Step 1:/ }).getAttribute('aria-label')).toBe(before)
})

test('opening PROJECTS closes HELP and the other way round', async () => {
  await app()
  fireEvent.click(helpKey())
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  expect(dialog()).not.toBeInTheDocument()
  expect(await screen.findByRole('dialog', { name: 'Projects' })).toBeInTheDocument()
  fireEvent.click(helpKey())
  expect(dialog()).toBeInTheDocument()
  expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument()
})

test('Esc closes HELP and focus returns to the HELP key', async () => {
  await app()
  fireEvent.click(helpKey())
  fireEvent.keyDown(dialog()!, { key: 'Escape' })
  expect(dialog()).not.toBeInTheDocument()
  await waitFor(() => expect(helpKey()).toHaveFocus())
})

test('HELP reopens on the last tab used', async () => {
  await app()
  fireEvent.click(helpKey())
  fireEvent.click(within(dialog()!).getByRole('button', { name: 'CONTROLS' }))
  fireEvent.click(within(dialog()!).getByRole('button', { name: 'SLICE' }))
  fireEvent.click(within(dialog()!).getByRole('button', { name: 'CLOSE' }))
  fireEvent.click(helpKey())
  expect(within(dialog()!).getByRole('button', { name: 'CONTROLS' })).toHaveAttribute('aria-pressed', 'true')
  expect(within(dialog()!).getByRole('button', { name: 'SLICE' })).toHaveAttribute('aria-pressed', 'true')
})
