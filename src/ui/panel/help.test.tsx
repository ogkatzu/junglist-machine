/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { HelpPanel } from './HelpPanel'
import type { HelpPlace } from '../help/place'

function setup(place: HelpPlace = { tab: 'guide', area: 'header' }) {
  cleanup()
  const onPlace = vi.fn()
  const onShowMe = vi.fn()
  const onClose = vi.fn()
  render(<HelpPanel place={place} onPlace={onPlace} onShowMe={onShowMe} onClose={onClose} />)
  return { onPlace, onShowMe, onClose, dialog: screen.getByRole('dialog', { name: 'Help' }) }
}

test('opens on the tab in place and shows five guide steps', () => {
  const { dialog } = setup()
  expect(within(dialog).getByRole('button', { name: 'GUIDE' })).toHaveAttribute('aria-pressed', 'true')
  for (const name of ['LOAD', 'CHOP', 'GROOVE', 'BASS', 'ARRANGE', 'EXPORT']) expect(within(dialog).getByRole('button', { name: `Show me: ${name}` })).toBeInTheDocument()
  expect(dialog).toHaveTextContent(/v\d+\.\d+\.\d+/)
})

test("CONTROLS lists the area's entries with SHOW ME, KEYBOARD has none", () => {
  const { dialog } = setup({ tab: 'controls', area: 'grooves' })
  expect(within(dialog).getByRole('button', { name: 'Show me: GROOVES' })).toBeInTheDocument()
  expect(dialog).toHaveTextContent("built from your break's own drums")
})

test('KEYBOARD area shows the shortcuts without SHOW ME', () => {
  const { dialog } = setup({ tab: 'controls', area: 'keyboard' })
  expect(dialog).toHaveTextContent('Start and stop, from any screen.')
  expect(within(dialog).queryAllByRole('button', { name: /^Show me:/ })).toHaveLength(0)
})

test('switching tab or area calls onPlace', () => {
  const { dialog, onPlace } = setup()
  fireEvent.click(within(dialog).getByRole('button', { name: 'CONTROLS' }))
  expect(onPlace).toHaveBeenLastCalledWith({ tab: 'controls', area: 'header' })
  const c = setup({ tab: 'controls', area: 'header' })
  fireEvent.click(within(c.dialog).getByRole('button', { name: 'SLICE' }))
  expect(c.onPlace).toHaveBeenLastCalledWith({ tab: 'controls', area: 'slice' })
})

test('ArrowDown moves to the next area', () => {
  const { dialog, onPlace } = setup({ tab: 'controls', area: 'header' })
  const header = within(dialog).getByRole('button', { name: 'HEADER' })
  header.focus()
  fireEvent.keyDown(header, { key: 'ArrowDown' })
  expect(onPlace).toHaveBeenLastCalledWith({ tab: 'controls', area: 'cartridge' })
})

test("SHOW ME passes the step's show list and the current place", () => {
  const { dialog, onShowMe } = setup()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Show me: LOAD' }))
  expect(onShowMe).toHaveBeenCalledWith(['starters', 'load'], { tab: 'guide', area: 'header' })
  const c = setup({ tab: 'controls', area: 'grooves' })
  fireEvent.click(within(c.dialog).getByRole('button', { name: 'Show me: GROOVES' }))
  expect(c.onShowMe).toHaveBeenCalledWith(['grooves'], { tab: 'controls', area: 'grooves' })
})

test('Esc and CLOSE call onClose', () => {
  const { dialog, onClose } = setup()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'CLOSE' }))
  expect(onClose).toHaveBeenCalledTimes(2)
})

test('no text under 11px', () => {
  const css = readFileSync('src/ui/panel/panel.css', 'utf8')
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel]) => sel.trim().split(',').some((s) => /^\.(help|showme)/.test(s.trim())))
  expect(rules.length).toBeGreaterThan(0)
  for (const [, sel, body] of rules) for (const m of body.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) expect(Number(m[1]), sel.trim()).toBeGreaterThanOrEqual(11)
})
