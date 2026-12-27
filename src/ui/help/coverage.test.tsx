import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { memoryStore } from '../../storage/store'
import { fakeAudioBuffer } from '../../test/fakeAudio'
import { AREAS, entryById } from './content'

/** A new control isn't done until it has a help entry: this test fails for any control without one. */

const fake = vi.hoisted(() => ({ decode: vi.fn() }))

vi.mock('../../audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {}),
    stop: vi.fn(),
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
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
})

/** Everything you can press, type in, slide or drag on, outside HELP itself. */
const POINTER_SURFACES = ['[role=img][aria-label^="Break waveform"]', '.aloop']

function controls(root: HTMLElement): Element[] {
  const found = [...root.querySelectorAll(['button', 'input', 'select', '[role=slider]', ...POINTER_SURFACES].join(','))]
  return found.filter((el) => !el.closest('[data-help-exempt]'))
}

const helpIdOf = (el: Element) => el.closest('[data-help]')?.getAttribute('data-help') ?? null
const describeEl = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName

function untagged(state: string): string[] {
  return controls(document.body)
    .filter((el) => !entryById(helpIdOf(el) ?? ''))
    .map((el) => `${state}: ${describeEl(el)} (data-help=${helpIdOf(el)})`)
}

const seen = () => [...document.querySelectorAll('[data-help]')].map((el) => el.getAttribute('data-help')!)

async function walkStates(): Promise<{ missing: string[]; ids: Set<string> }> {
  const missing: string[] = []
  const ids = new Set<string>()
  const look = (state: string) => {
    missing.push(...untagged(state))
    for (const id of seen()) ids.add(id)
  }
  render(<App store={Promise.resolve(memoryStore())} />)
  await screen.findByRole('button', { name: /^Projects: / })
  look('empty')
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1, 2])], 'amen.wav', { type: 'audio/wav' }))
  await screen.findByRole('img', { name: /Break waveform/ })
  fireEvent.click(screen.getByRole('button', { name: /^Step 1:/ }))
  look('break loaded')
  fireEvent.click(screen.getByRole('button', { name: 'BASS' }))
  look('bass empty')
  fireEvent.click(screen.getByRole('button', { name: 'ROLLER' }))
  fireEvent.click(screen.getByRole('button', { name: 'Pattern B' }))
  fireEvent.click(screen.getByRole('button', { name: '4 bars' }))
  fireEvent.click(screen.getByRole('button', { name: 'Step 1, A' }))
  look('bass')
  fireEvent.click(screen.getByRole('button', { name: 'ARRANGE' }))
  look('arrange')
  fireEvent.click(screen.getByRole('button', { name: 'EXPORT' }))
  look('export')
  fireEvent.click(screen.getByRole('button', { name: /^Projects: / }))
  await screen.findByRole('dialog', { name: 'Projects' })
  look('projects')
  return { missing, ids }
}

test('every control in every state has a help entry, and every entry is on the panel somewhere', async () => {
  const { missing, ids } = await walkStates()
  expect(missing).toEqual([])
  // tags don't nest: a broad tag around a group of tagged keys would let a new key in it pass without its own entry
  const nested = [...document.querySelectorAll('[data-help] [data-help]')].map((el) => `${el.getAttribute('data-help')} inside ${el.parentElement!.closest('[data-help]')!.getAttribute('data-help')}`)
  expect(nested).toEqual([])
  const keyboard = new Set(AREAS.find((a) => a.id === 'keyboard')!.entries.map((e) => e.id))
  const notFound = AREAS.flatMap((a) => a.entries)
    .map((e) => e.id)
    .filter((id) => !keyboard.has(id) && !ids.has(id))
  expect(notFound).toEqual([])
})
