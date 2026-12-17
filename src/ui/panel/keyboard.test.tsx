import { fireEvent, render } from '@testing-library/react'
import { vi } from 'vitest'
import { useKeyboard } from './useKeyboard'

function setup() {
  const h = {
    togglePlay: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    clearSelected: vi.fn(),
    muteSelected: vi.fn(),
    selectPrev: vi.fn(),
    selectNext: vi.fn(),
    hearSlice: vi.fn(),
  }
  function Probe() {
    useKeyboard(h)
    return (
      <>
        <input aria-label="field" />
        <div role="slider" aria-label="fader" tabIndex={0} />
      </>
    )
  }
  const view = render(<Probe />)
  return { h, input: view.getByLabelText('field'), slider: view.getByLabelText('fader') }
}

test('Space toggles playback, once per press', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space', repeat: true })
  expect(h.togglePlay).toHaveBeenCalledTimes(1)
})

test('Space stops a focused button from also clicking', () => {
  setup()
  const ev = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true })
  document.body.dispatchEvent(ev)
  expect(ev.defaultPrevented).toBe(true)
})

test('keys typed in a text field are left alone', () => {
  const { h, input } = setup()
  fireEvent.keyDown(input, { key: ' ', code: 'Space' })
  fireEvent.keyDown(input, { key: 'Backspace' })
  expect(h.togglePlay).not.toHaveBeenCalled()
  expect(h.clearSelected).not.toHaveBeenCalled()
})

test('Cmd+Z undoes, Cmd+Shift+Z redoes, Ctrl works too', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: 'z', metaKey: true })
  fireEvent.keyDown(document.body, { key: 'Z', metaKey: true, shiftKey: true })
  fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
  expect(h.undo).toHaveBeenCalledTimes(2)
  expect(h.redo).toHaveBeenCalledTimes(1)
})

test('Delete clears, M mutes, arrows move the selection', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: 'Delete' })
  fireEvent.keyDown(document.body, { key: 'Backspace' })
  fireEvent.keyDown(document.body, { key: 'm', code: 'KeyM' })
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(h.clearSelected).toHaveBeenCalledTimes(2)
  expect(h.muteSelected).toHaveBeenCalledTimes(1)
  expect(h.selectPrev).toHaveBeenCalledTimes(1)
  expect(h.selectNext).toHaveBeenCalledTimes(1)
})

test('M with Cmd held is not a mute', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: 'm', code: 'KeyM', metaKey: true })
  expect(h.muteSelected).not.toHaveBeenCalled()
})

test('1 to 8 hear slices 1 to 8, q to i hear slices 9 to 16', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: '1', code: 'Digit1' })
  fireEvent.keyDown(document.body, { key: '8', code: 'Digit8' })
  fireEvent.keyDown(document.body, { key: 'q', code: 'KeyQ' })
  fireEvent.keyDown(document.body, { key: 'I', code: 'KeyI' })
  expect(h.hearSlice.mock.calls).toEqual([[0], [7], [8], [15]])
})

test('pad keys are ignored in a text field, on a fader, and with Cmd, Ctrl or Alt', () => {
  const { h, input, slider } = setup()
  fireEvent.keyDown(input, { key: '1', code: 'Digit1' })
  fireEvent.keyDown(slider, { key: '2', code: 'Digit2' })
  fireEvent.keyDown(document.body, { key: 'q', code: 'KeyQ', metaKey: true })
  fireEvent.keyDown(document.body, { key: 'w', code: 'KeyW', ctrlKey: true })
  fireEvent.keyDown(document.body, { key: 'e', code: 'KeyE', altKey: true })
  fireEvent.keyDown(document.body, { key: '9', code: 'Digit9' })
  expect(h.hearSlice).not.toHaveBeenCalled()
})

test('pads follow the key position, so they work on any keyboard layout', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: '/', code: 'KeyQ' })
  fireEvent.keyDown(document.body, { key: '&', code: 'Digit1' })
  expect(h.hearSlice.mock.calls).toEqual([[8], [0]])
})

test('M mutes by key position, so it works on any layout', () => {
  const { h } = setup()
  fireEvent.keyDown(document.body, { key: 'צ', code: 'KeyM' })
  expect(h.muteSelected).toHaveBeenCalledTimes(1)
})
