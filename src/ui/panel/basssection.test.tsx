import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { BassSection } from './BassSection'
import { LinePanel } from './LinePanel'

const sound = { id: '808-sub', grit: 0.31, filter: 1, tail: 0.5, glide: 0.26, loop: false }

test('RESET puts the faders back', () => {
  const dispatch = vi.fn()
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={dispatch} onHear={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'RESET' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'resetBassSound' })
})

test('the faders show 0–100 and end labels', () => {
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={vi.fn()} onHear={vi.fn()} />)
  expect(screen.getByRole('slider', { name: 'TAIL' })).toHaveAttribute('aria-valuenow', '50')
  expect(screen.getByRole('slider', { name: 'GRIT' })).toHaveAttribute('aria-valuenow', '31')
  for (const w of ['CLEAN', 'DIRTY', 'SHORT', 'LONG', 'QUICK', 'SLOW']) expect(screen.getByText(w)).toBeInTheDocument()
  expect(screen.queryByRole('slider', { name: 'MIX' })).toBeNull()
})

test('HEAR calls onHear; a SOUND key dispatches its preset', () => {
  const dispatch = vi.fn()
  const onHear = vi.fn()
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={dispatch} onHear={onHear} />)
  fireEvent.click(screen.getByRole('button', { name: 'HEAR' }))
  expect(onHear).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '808 SUB' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'bassSound', id: '808-sub', values: { grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false } })
})

test('LinePanel lights the current line and picks', () => {
  const onPick = vi.fn()
  render(<LinePanel current="half" onPick={onPick} />)
  expect(screen.getByRole('button', { name: 'HALF' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'DRIFT' }))
  expect(onPick).toHaveBeenCalledWith('drift')
})
