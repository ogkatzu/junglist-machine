import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { memoryStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'
import { entryById } from './ui/help/content'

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
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})
afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
})

async function app() {
  render(<App store={Promise.resolve(memoryStore())} />)
  await screen.findByRole('button', { name: /^Projects: / })
}
async function withBreak() {
  await app()
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
}
const help = () => screen.queryByRole('dialog', { name: 'Help' })
const strip = () => screen.queryByRole('status', { name: 'Show me' })
const framed = () => [...document.querySelectorAll('.showme')].map((el) => el.getAttribute('data-help'))

/** opens HELP on CONTROLS at an area and presses SHOW ME on one entry */
function showMe(area: string, entry: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Help' }))
  const d = help()!
  if (within(d).getByRole('button', { name: 'CONTROLS' }).getAttribute('aria-pressed') !== 'true') fireEvent.click(within(d).getByRole('button', { name: 'CONTROLS' }))
  fireEvent.click(within(help()!).getByRole('button', { name: area }))
  fireEvent.click(within(help()!).getByRole('button', { name: `Show me: ${entry}` }))
}
function guideShowMe(step: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Help' }))
  fireEvent.click(within(help()!).getByRole('button', { name: `Show me: ${step}` }))
}

test('SHOW ME closes HELP, frames GROOVES and shows its sentence', async () => {
  await withBreak()
  showMe('GROOVES', 'GROOVES')
  expect(help()).not.toBeInTheDocument()
  expect(framed()).toEqual(['grooves'])
  expect(strip()).toHaveTextContent(entryById('grooves')!.text)
})

test('SHOW ME on an ARRANGE control switches to ARRANGE', async () => {
  await withBreak()
  showMe('ARRANGE', 'LOOP')
  expect(screen.getByRole('button', { name: 'ARRANGE' })).toHaveAttribute('aria-pressed', 'true')
  expect(framed()).toEqual(['loop'])
})

test('SHOW ME on a control in the current view does not switch', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: 'ARRANGE' }))
  showMe('STEPS', 'START')
  expect(screen.getByRole('button', { name: 'ARRANGE' })).toHaveAttribute('aria-pressed', 'true')
  expect(framed()).toEqual(['play'])
})

test('SHOW ME on a PROJECTS entry frames the project key and says how to open it', async () => {
  await app()
  showMe('PROJECTS', 'DUPLICATE')
  expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument()
  expect(framed()).toEqual(['project'])
  expect(strip()).toHaveTextContent('PRESS THE PROJECT NAME TO OPEN PROJECTS.')
})

test('SHOW ME on an absent control shows its absent line', async () => {
  await app()
  showMe('WAVEFORM', 'DRUM')
  expect(strip()).toHaveTextContent('THIS SHOWS UP ONCE A BREAK IS LOADED.')
  expect(framed()).toEqual([])
})

test('GUIDE LOAD shows the starters with no break and LOAD with a break', async () => {
  await app()
  guideShowMe('LOAD')
  expect(framed()).toEqual(['starters'])
  fireEvent.click(within(strip()!).getByRole('button', { name: 'OK' }))
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
  guideShowMe('LOAD')
  expect(framed()).toEqual(['load'])
})

test('BACK TO HELP reopens HELP at the same area', async () => {
  await withBreak()
  showMe('SLICE', 'ROLL')
  fireEvent.click(within(strip()!).getByRole('button', { name: 'BACK TO HELP' }))
  expect(strip()).not.toBeInTheDocument()
  expect(within(help()!).getByRole('button', { name: 'SLICE' })).toHaveAttribute('aria-pressed', 'true')
})

test('OK and Esc dismiss the strip; Esc does not close anything else', async () => {
  await withBreak()
  showMe('GROOVES', 'GROOVES')
  fireEvent.click(within(strip()!).getByRole('button', { name: 'OK' }))
  expect(strip()).not.toBeInTheDocument()
  expect(framed()).toEqual([])
  showMe('GROOVES', 'GROOVES')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(strip()).not.toBeInTheDocument()
  expect(help()).not.toBeInTheDocument()
})

test('the frame comes off after the blink', async () => {
  await withBreak()
  vi.useFakeTimers()
  showMe('GROOVES', 'GROOVES')
  expect(framed()).toEqual(['grooves'])
  act(() => vi.advanceTimersByTime(1600))
  expect(framed()).toEqual([])
  expect(strip()).toBeInTheDocument()
})

test('the panel keyboard works while the strip shows', async () => {
  await withBreak()
  showMe('GROOVES', 'GROOVES')
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
  expect(fake.play).toHaveBeenCalledTimes(1)
})

test('the strip moves to the top when the control sits low on the machine', async () => {
  await withBreak()
  const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('app')) return rect(0, 900)
    if (this.getAttribute('data-help') === 'bar-keys') return rect(840, 50)
    return rect(100, 20)
  })
  showMe('STEPS', 'BAR')
  expect(strip()).toHaveClass('top')
  fireEvent.click(within(strip()!).getByRole('button', { name: 'OK' }))
  showMe('GROOVES', 'GROOVES')
  expect(strip()).not.toHaveClass('top')
  vi.restoreAllMocks()
})

test('SHOW ME on START from EXPORT switches to the steps and frames START', async () => {
  await withBreak()
  fireEvent.click(screen.getByRole('button', { name: 'EXPORT' }))
  showMe('STEPS', 'START')
  expect(screen.getByRole('button', { name: 'CHOP+GROOVE' })).toHaveAttribute('aria-pressed', 'true')
  expect(framed()).toEqual(['play'])
})

test('opening PROJECTS from the strip clears the strip, and Esc then closes only PROJECTS', async () => {
  await app()
  showMe('PROJECTS', 'DUPLICATE')
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  const projects = await screen.findByRole('dialog', { name: 'Projects' })
  expect(strip()).not.toBeInTheDocument()
  fireEvent.keyDown(projects, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Projects' })).not.toBeInTheDocument()
})

test('SHOW ME on keys that rest until a break is loaded frames them and says why', async () => {
  await app()
  guideShowMe('GROOVE')
  expect(framed()).toEqual(['grooves'])
  expect(strip()).toHaveTextContent('THIS SHOWS UP ONCE A BREAK IS LOADED.')
})

test('SHOW ME frames every row of an ARRANGE group', async () => {
  await withBreak()
  showMe('ARRANGE', 'BARS')
  expect(framed()).toEqual(['arrange-bars', 'arrange-bars', 'arrange-bars', 'arrange-bars'])
})
