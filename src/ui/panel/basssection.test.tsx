import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { BassSection } from './BassSection'
import { LinePanel } from './LinePanel'

const sound = { preset: 'warm-bukem' as const, mix: 0.35, tone: 0.5, glide: 0.4 }

test('RESET reloads the current preset', () => {
  const dispatch = vi.fn()
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={dispatch} onHear={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'RESET' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'bassSound', id: 'warm-bukem' })
})

test('the faders show 0–100 and end labels', () => {
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={vi.fn()} onHear={vi.fn()} />)
  expect(screen.getByRole('slider', { name: 'TONE' })).toHaveAttribute('aria-valuenow', '50')
  for (const w of ['SUB', 'REESE', 'DARK', 'BRIGHT', 'QUICK', 'SLOW']) expect(screen.getByText(w)).toBeInTheDocument()
})

test('HEAR calls onHear; a SOUND key dispatches its preset', () => {
  const dispatch = vi.fn()
  const onHear = vi.fn()
  render(<BassSection sound={sound} keyLabel="A MINOR" dispatch={dispatch} onHear={onHear} />)
  fireEvent.click(screen.getByRole('button', { name: 'HEAR' }))
  expect(onHear).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'DARK STAB' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'bassSound', id: 'dark-stab' })
})

test('LinePanel lights the current line and picks', () => {
  const onPick = vi.fn()
  render(<LinePanel current="half" onPick={onPick} />)
  expect(screen.getByRole('button', { name: 'HALF' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'DRIFT' }))
  expect(onPick).toHaveBeenCalledWith('drift')
})
