import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { BassPattern } from '../../model/bass'
import type { NoteName } from '../../model/song'
import { NoteScreen } from './NoteScreen'

const NAMES: NoteName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A']
const pattern: BassPattern = {
  bars: 2,
  notes: [
    { start: 0, length: 3, row: 0, slide: false },
    { start: 6, length: 2, row: 2, slide: true },
    { start: 20, length: 4, row: 4, slide: false },
  ],
}

function screenWith(over: Partial<Parameters<typeof NoteScreen>[0]> = {}) {
  const props = {
    pattern,
    bar: 0,
    rowNames: NAMES,
    playingStep: null,
    selected: null,
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onResize: vi.fn(),
    onDelete: vi.fn(),
    onToggleSlide: vi.fn(),
    ...over,
  }
  const view = render(<NoteScreen {...props} />)
  return { props, ...view }
}

test('clicking an empty cell adds a note there', async () => {
  const { props } = screenWith()
  await userEvent.click(screen.getByRole('button', { name: 'Step 5, C' }))
  expect(props.onAdd).toHaveBeenCalledWith(4, 2)
})

test('clicking a note selects it; clicking the selected note deletes it', async () => {
  const { props, rerender } = screenWith()
  await userEvent.click(screen.getByRole('button', { name: 'C, steps 7 to 8, slide' }))
  expect(props.onSelect).toHaveBeenCalledWith(1)
  rerender(<NoteScreen {...props} selected={1} />)
  await userEvent.click(screen.getByRole('button', { name: 'C, steps 7 to 8, slide' }))
  expect(props.onDelete).toHaveBeenCalledWith(1)
})

test('keyboard: S toggles slide, Delete removes, arrows walk the notes', () => {
  const { props } = screenWith({ selected: 1 })
  const grid = screen.getByRole('group', { name: 'Note screen' })
  fireEvent.keyDown(grid, { key: 's' })
  expect(props.onToggleSlide).toHaveBeenCalledWith(1)
  fireEvent.keyDown(grid, { key: 'Delete' })
  expect(props.onDelete).toHaveBeenCalledWith(1)
  fireEvent.keyDown(grid, { key: 'ArrowRight' })
  expect(props.onSelect).toHaveBeenCalledWith(2)
  fireEvent.keyDown(grid, { key: 'ArrowLeft' })
  expect(props.onSelect).toHaveBeenCalledWith(0)
})

test('bar 2 of a 2-bar pattern shows only its own notes', () => {
  screenWith({ bar: 1 })
  expect(screen.getAllByRole('button', { name: /, steps / })).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'E, steps 5 to 8' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Step 1, A' })).toBeInTheDocument()
})

test('HOME labels both A rows', () => {
  screenWith()
  expect(screen.getAllByText('HOME')).toHaveLength(2)
})

test('the playhead shows on the step playing in the bar in view', () => {
  const { container, rerender, props } = screenWith({ playingStep: 5 })
  expect(container.querySelector('.ph')).toBeInTheDocument()
  rerender(<NoteScreen {...props} playingStep={20} />)
  expect(container.querySelector('.ph')).not.toBeInTheDocument()
})
