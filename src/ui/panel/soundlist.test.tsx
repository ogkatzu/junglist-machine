import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { SAMPLE_START, SUB_808 } from '../../model/bass'
import type { BassRecord } from '../../model/bassLibrary'
import { SoundList } from './SoundList'
import { TunePanel } from './TunePanel'

const rec = (n: number, name: string, home = 33, loop = false): BassRecord => ({
  id: String(n).repeat(64).slice(0, 64),
  name,
  home,
  fine: 0,
  last: { ...SAMPLE_START, loop },
  addedAt: n,
})
const ZED = rec(1, 'ZED BASS', 44, true)
const ARABIAN = rec(2, 'ARABIAN SUB', 32)

function list(over: Partial<Parameters<typeof SoundList>[0]> = {}) {
  const props = { records: [ZED, ARABIAN], current: SUB_808, notice: null, onPick: vi.fn(), onLoad: vi.fn(), onRemove: vi.fn(), ...over }
  render(<SoundList {...props} />)
  return props
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const lines = () => screen.getAllByRole('button').filter((b) => b.closest('.soundlines'))

test('808 SUB is first, then samples A–Z, numbered, with home note and ONCE / LOOP', () => {
  list()
  const shown = lines().map((b) => b.textContent)
  expect(shown).toEqual(['01808 SUB—', '02ARABIAN SUBG#1ONCE', '03ZED BASSG#2LOOP'])
  expect(screen.getByText('3 SOUNDS')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '808 SUB' })).toHaveAttribute('aria-pressed', 'true')
})

test('clicking a line picks it', () => {
  const p = list()
  press('ZED BASS')
  expect(p.onPick).toHaveBeenCalledWith(ZED.id)
})

test('UP and DOWN pick the neighbours and stop at the ends', () => {
  const p = list()
  press('UP')
  expect(p.onPick).not.toHaveBeenCalled()
  press('DOWN')
  expect(p.onPick).toHaveBeenLastCalledWith(ARABIAN.id)
})

test('DOWN stops at the last sound', () => {
  const p = list({ current: ZED.id })
  press('DOWN')
  expect(p.onPick).not.toHaveBeenCalled()
  press('UP')
  expect(p.onPick).toHaveBeenLastCalledWith(ARABIAN.id)
})

test('REMOVE needs a second press, and anything else in between disarms it', () => {
  const p = list({ current: ZED.id })
  press('REMOVE')
  expect(p.onRemove).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'SURE?' })).toBeInTheDocument()
  press('UP')
  expect(screen.getByRole('button', { name: 'REMOVE' })).toBeInTheDocument()
  press('REMOVE')
  press('SURE?')
  expect(p.onRemove).toHaveBeenCalledWith(ZED.id)
})

test('REMOVE is disabled on 808 SUB', () => {
  list()
  expect(screen.getByRole('button', { name: 'REMOVE' })).toBeDisabled()
})

test('LOAD hands over every picked file and the same file can be picked again', () => {
  const p = list()
  const input = screen.getByLabelText('Choose bass sound files') as HTMLInputElement
  expect(input).toHaveAttribute('multiple')
  expect(input).toHaveAttribute('accept', 'audio/*')
  const a = new File([new Uint8Array([1])], 'a.wav')
  const b = new File([new Uint8Array([2])], 'b.wav')
  fireEvent.change(input, { target: { files: [a, b] } })
  expect(p.onLoad).toHaveBeenCalledWith([a, b])
  expect(input.value).toBe('')
})

test('the notice line takes the header', () => {
  list({ notice: "THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB" })
  expect(screen.getByText("THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB")).toBeInTheDocument()
  expect(screen.queryByText('3 SOUNDS')).toBeNull()
})

test('the lit line is scrolled into view when the list arrives after it', () => {
  // jsdom has no layout: lines are 20 high, the screen shows two
  const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('sline') ? [...this.parentElement!.children].indexOf(this) * 20 : 0
  })
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20)
  const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40)
  try {
    const props = { records: [] as BassRecord[], current: ZED.id, notice: null, onPick: vi.fn(), onLoad: vi.fn(), onRemove: vi.fn() }
    const { rerender } = render(<SoundList {...props} />)
    const box = document.querySelector('.soundlines') as HTMLElement
    expect(box.scrollTop).toBe(0)
    rerender(<SoundList {...props} records={[ZED, ARABIAN]} />)
    // ZED BASS is the third line: 40 to 60
    expect(box.scrollTop).toBe(20)
  } finally {
    top.mockRestore()
    height.mockRestore()
    client.mockRestore()
  }
})

describe('TunePanel', () => {
  const tune = (over: Partial<Parameters<typeof TunePanel>[0]> = {}) => {
    const props = { record: { ...ZED, fine: -20 }, tuning: false, onTune: vi.fn(), onNote: vi.fn(), onFine: vi.fn(), ...over }
    render(<TunePanel {...props} />)
    return props
  }

  test('shows the home note and fine, and the keys call back', () => {
    const p = tune()
    expect(screen.getByText('G#2')).toBeInTheDocument()
    expect(screen.getByText('FINE −20')).toBeInTheDocument()
    press('TUNE')
    expect(p.onTune).toHaveBeenCalled()
    press('LOWER')
    expect(p.onNote).toHaveBeenLastCalledWith(-1)
    press('HIGHER')
    expect(p.onNote).toHaveBeenLastCalledWith(1)
    press('FINE −')
    expect(p.onFine).toHaveBeenLastCalledWith(-1)
    press('FINE +')
    expect(p.onFine).toHaveBeenLastCalledWith(1)
  })

  test('TUNE is lit while tuning', () => {
    tune({ tuning: true })
    expect(screen.getByRole('button', { name: 'TUNE' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('808 SUB is always in tune: the keys are off', () => {
    tune({ record: null })
    expect(screen.getByText('808 SUB IS ALWAYS IN TUNE.')).toBeInTheDocument()
    for (const k of ['TUNE', 'LOWER', 'HIGHER', 'FINE −', 'FINE +']) expect(screen.getByRole('button', { name: k })).toBeDisabled()
  })
})
