import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { SAMPLE_START } from '../../model/bass'
import type { BassRecord } from '../../model/bassLibrary'
import { BassSection } from './BassSection'
import { LinePanel } from './LinePanel'

const sound = { id: '808-sub', grit: 0.31, filter: 1, tail: 0.5, glide: 0.26, loop: false }
const DRED: BassRecord = { id: 'a'.repeat(64), name: 'DRED BASS', home: 30, fine: 0, last: SAMPLE_START, addedAt: 1 }
const dred = { id: DRED.id, ...SAMPLE_START }

function section(over: Partial<Parameters<typeof BassSection>[0]> = {}) {
  const props = {
    sound,
    records: [DRED],
    notice: null,
    tuning: false,
    dispatch: vi.fn(),
    onHear: vi.fn(),
    onPick: vi.fn(),
    onLoad: vi.fn(),
    onRemove: vi.fn(),
    onTune: vi.fn(),
    onNote: vi.fn(),
    onFine: vi.fn(),
    ...over,
  }
  render(<BassSection {...props} />)
  return props
}

test('RESET puts the faders back', () => {
  const p = section()
  fireEvent.click(screen.getByRole('button', { name: 'RESET' }))
  expect(p.dispatch).toHaveBeenCalledWith({ type: 'resetBassSound' })
})

test('the faders show 0–100 and end labels', () => {
  section({ sound: { ...dred, tail: 0.5, grit: 0.31, filter: 0.9 } })
  expect(screen.getByRole('slider', { name: 'TAIL' })).toHaveAttribute('aria-valuenow', '50')
  expect(screen.getByRole('slider', { name: 'GRIT' })).toHaveAttribute('aria-valuenow', '31')
  expect(screen.getByRole('slider', { name: 'FILTER' })).toHaveAttribute('aria-valuenow', '90')
  for (const w of ['CLEAN', 'DIRTY', 'DARK', 'BRIGHT', 'SHORT', 'LONG', 'QUICK', 'SLOW']) expect(screen.getByText(w)).toBeInTheDocument()
  expect(screen.queryByRole('slider', { name: 'MIX' })).toBeNull()
})

test('HEAR calls onHear; clicking a line in the list picks it', () => {
  const p = section()
  fireEvent.click(screen.getByRole('button', { name: 'HEAR' }))
  expect(p.onHear).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'DRED BASS' }))
  expect(p.onPick).toHaveBeenCalledWith(DRED.id)
})

test('the strip names the sound', () => {
  section({ sound: dred })
  expect(screen.getByText('BASS VOICE · DRED BASS')).toBeInTheDocument()
})

test('on 808 SUB, FILTER and ONCE / LOOP are off', () => {
  section()
  expect(screen.getByText('BASS VOICE · 808 SUB')).toBeInTheDocument()
  expect(screen.getByRole('slider', { name: 'FILTER' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'ONCE' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'LOOP' })).toBeDisabled()
})

test('on a sample, ONCE / LOOP set how long notes play', () => {
  const p = section({ sound: dred })
  expect(screen.getByRole('button', { name: 'ONCE' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'LOOP' }))
  expect(p.dispatch).toHaveBeenCalledWith({ type: 'setBassSound', patch: { loop: true } })
  const filter = screen.getByRole('slider', { name: 'FILTER' })
  fireEvent.keyDown(filter, { key: 'ArrowDown' })
  fireEvent.keyUp(filter, { key: 'ArrowDown' })
  expect(p.dispatch).toHaveBeenCalledWith({ type: 'setBassSound', patch: { filter: 0.89 } })
})

test('the TUNE panel shows the lit sample, and says 808 SUB is always in tune', () => {
  section({ sound: dred })
  expect(document.querySelector('.tunescreen')).toHaveTextContent('HOME NOTEF#1FINE 0')
  expect(screen.getByRole('button', { name: 'TUNE' })).toBeEnabled()
})

test('on 808 SUB, TUNE says it is always in tune', () => {
  section()
  expect(screen.getByText('808 SUB IS ALWAYS IN TUNE.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'TUNE' })).toBeDisabled()
})

test('LinePanel lights the current line and picks', () => {
  const onPick = vi.fn()
  render(<LinePanel current="half" onPick={onPick} />)
  expect(screen.getByRole('button', { name: 'HALF' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'DRIFT' }))
  expect(onPick).toHaveBeenCalledWith('drift')
})
