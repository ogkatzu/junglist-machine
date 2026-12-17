import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ExportSection, type LastExport } from './ExportSection'
import { TapeStrip } from './TapeStrip'
import type { RenderRange } from '../../model/renderRange'
import { arrangedSong } from '../../test/songs'

const LOOP: RenderRange = { kind: 'loop', fromBar: 16, bars: 8, seconds: (8 * 16 * 60) / 170 / 4 }
const PATTERN: RenderRange = { kind: 'pattern', pattern: 'A', bars: 4, seconds: (4 * 16 * 60) / 170 / 4 }

function setup(over: Partial<Parameters<typeof ExportSection>[0]> = {}) {
  const p = {
    song: arrangedSong(),
    range: LOOP,
    fileName: 'Rainy Amen',
    onFileName: vi.fn(),
    onRender: vi.fn(),
    progress: null,
    last: null,
    error: null,
    ...over,
  }
  render(<ExportSection {...p} />)
  return p
}
const lamp = (word: string) => screen.getByText(word).closest('.xsrc')
const renderKey = () => screen.getByRole('button', { name: 'RENDER' })

test('the lit lamp says what will render', () => {
  setup()
  expect(lamp('LOOP')).toHaveClass('on')
  expect(lamp('SONG')).not.toHaveClass('on')
  expect(lamp('PATTERN')).not.toHaveClass('on')
})

test('a loop reads as its bars and length', () => {
  setup()
  expect(screen.getByRole('img', { name: '17-24' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: '0:11' })).toBeInTheDocument()
  expect(screen.getByText('TURN THE LOOP OFF IN ARRANGE TO RENDER THE WHOLE SONG.')).toBeInTheDocument()
})

test('a pattern reads as its letter and length', () => {
  setup({ range: PATTERN })
  expect(lamp('PATTERN')).toHaveClass('on')
  expect(screen.getByRole('img', { name: 'A' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: '0:06' })).toBeInTheDocument()
  expect(screen.getByText('NOTHING ARRANGED YET, SO THIS RENDERS PATTERN A.')).toBeInTheDocument()
})

test('with no break, RENDER is off and says why', () => {
  setup({ range: { kind: 'none' } })
  expect(screen.getByText('LOAD A BREAK FIRST')).toBeInTheDocument()
  expect(renderKey()).toBeDisabled()
})

test('the file name field edits the name, with .WAV after it', () => {
  const p = setup()
  const box = screen.getByRole('textbox', { name: 'File name' })
  expect(box).toHaveValue('Rainy Amen')
  expect(screen.getByText('.WAV')).toBeInTheDocument()
  fireEvent.change(box, { target: { value: 'Dub' } })
  expect(p.onFileName).toHaveBeenCalledWith('Dub')
  fireEvent.click(renderKey())
  expect(p.onRender).toHaveBeenCalled()
})

test('while rendering, the meter fills and RENDER stays down', () => {
  setup({ progress: 5 })
  expect(document.querySelectorAll('.xmeter i.on')).toHaveLength(5)
  expect(document.querySelectorAll('.xmeter i')).toHaveLength(12)
  expect(renderKey()).toBeDisabled()
  expect(renderKey()).toHaveAttribute('aria-pressed', 'true')
})

test('LAST EXPORT shows the file, what it was, its length and size; errors show there too', () => {
  const last: LastExport = { file: 'Name.wav', kind: 'song', seconds: 91, bytes: 16 * 1048576, at: new Date(2026, 11, 17, 19, 42) }
  setup({ last, error: "Couldn't render: out of memory" })
  expect(screen.getByText('NAME.WAV · SONG · 1:31 · 16.0 MB · 19:42')).toBeInTheDocument()
  expect(screen.getByText("Couldn't render: out of memory")).toBeInTheDocument()
})

test('the tape strip lights exactly the bars going into the file', () => {
  const { container } = render(<TapeStrip arrangement={arrangedSong().arrangement} range={{ kind: 'song', fromBar: 0, bars: 3, seconds: 1 }} />)
  const cells = [...container.querySelectorAll('.tcell')]
  expect(cells).toHaveLength(128)
  expect(cells.flatMap((c, i) => (c.classList.contains('on') ? [i] : []))).toEqual([0, 1, 2])
})

test('outside the range, painted bars are dimmed', () => {
  const { container } = render(<TapeStrip arrangement={arrangedSong().arrangement} range={LOOP} />)
  const cells = [...container.querySelectorAll('.tcell')]
  expect(cells.flatMap((c, i) => (c.classList.contains('dim') ? [i] : []))).toEqual([0, 2])
  expect(cells.flatMap((c, i) => (c.classList.contains('on') ? [i] : []))).toEqual([16, 17, 18, 19, 20, 21, 22, 23])
})
