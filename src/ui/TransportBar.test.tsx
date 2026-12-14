import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { AudioEngine } from '../audio/engine'
import { TransportBar } from './TransportBar'

function fakeEngine(): AudioEngine {
  let playing = false
  return {
    play: vi.fn(async () => { playing = true }),
    stop: vi.fn(() => { playing = false }),
    setTempo: vi.fn(),
    isPlaying: () => playing,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    onStep: vi.fn(() => () => {}),
    decode: vi.fn(),
  }
}

function setup(tempo = 170) {
  const engine = fakeEngine()
  const onTempoChange = vi.fn()
  const user = userEvent.setup()
  render(<TransportBar engine={engine} tempo={tempo} onTempoChange={onTempoChange} />)
  return { engine, onTempoChange, user, tempoField: screen.getByLabelText('Tempo') }
}

test('Play button starts and then stops playback', async () => {
  const { engine, user } = setup()
  await user.click(screen.getByRole('button', { name: 'Play' }))
  expect(engine.play).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Stop' }))
  expect(engine.stop).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
})

test('Space toggles playback', async () => {
  const { engine, user } = setup()
  await user.keyboard(' ')
  expect(engine.play).toHaveBeenCalledTimes(1)
  await user.keyboard(' ')
  expect(engine.stop).toHaveBeenCalledTimes(1)
})

test('Space typed in the tempo field does not toggle playback', async () => {
  const { engine, user, tempoField } = setup()
  await user.click(tempoField)
  await user.keyboard(' ')
  expect(engine.play).not.toHaveBeenCalled()
})

test('a too-fast tempo is clamped to 185 on Enter', async () => {
  const { onTempoChange, user, tempoField } = setup()
  await user.clear(tempoField)
  await user.type(tempoField, '300{Enter}')
  expect(onTempoChange).toHaveBeenLastCalledWith(185)
  expect(tempoField).toHaveValue(185)
})

test('a too-slow tempo is clamped to 150 on blur', async () => {
  const { onTempoChange, user, tempoField } = setup()
  await user.clear(tempoField)
  await user.type(tempoField, '90')
  await user.tab()
  expect(onTempoChange).toHaveBeenLastCalledWith(150)
  expect(tempoField).toHaveValue(150)
})

test('an emptied tempo field restores the previous tempo without a change', async () => {
  const { onTempoChange, user, tempoField } = setup()
  await user.clear(tempoField)
  await user.tab()
  expect(onTempoChange).not.toHaveBeenCalled()
  expect(tempoField).toHaveValue(170)
})

test('typing does not change the tempo until committed', async () => {
  const { onTempoChange, user, tempoField } = setup()
  await user.clear(tempoField)
  await user.type(tempoField, '175')
  expect(onTempoChange).not.toHaveBeenCalled()
})

test('Space after clicking Play stops exactly once (focused button is not toggled twice)', async () => {
  const { engine, user } = setup()
  await user.click(screen.getByRole('button', { name: 'Play' }))
  await user.keyboard(' ')
  expect(engine.stop).toHaveBeenCalledTimes(1)
  expect(engine.play).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
})

test('if audio refuses to start, the button goes back to Play', async () => {
  const { engine, user } = setup()
  vi.mocked(engine.play).mockRejectedValueOnce(new Error('not allowed'))
  await user.click(screen.getByRole('button', { name: 'Play' }))
  expect(await screen.findByRole('button', { name: 'Play' })).toBeInTheDocument()
})

test('holding Space down (key auto-repeat) does not keep toggling', () => {
  const { engine } = setup()
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space', repeat: true })
  fireEvent.keyDown(document.body, { key: ' ', code: 'Space', repeat: true })
  expect(engine.play).toHaveBeenCalledTimes(1)
  expect(engine.stop).not.toHaveBeenCalled()
})
