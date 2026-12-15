import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { chopEqual } from '../../model/breakInfo'
import { emptyPattern, updateStep } from '../../model/pattern'
import { StepSection } from './StepSection'
import { TransportRow } from './TransportRow'

const slices = chopEqual(7.03, 16).map((s) => ({ ...s, kind: 's' as const }))

function steps(over: Partial<Parameters<typeof StepSection>[0]> = {}) {
  const props = {
    pattern: updateStep(updateStep(emptyPattern(2), 0, { slice: 0 }), 4, { slice: 1, muted: true }),
    slices,
    selected: null,
    playing: null,
    viewBar: 0,
    hasBreak: true,
    isPlaying: false,
    onSelect: vi.fn(),
    onViewBar: vi.fn(),
    onPlay: vi.fn(),
    onStop: vi.fn(),
    ...over,
  }
  const view = render(<StepSection {...props} />)
  return { props, ...view }
}

describe('StepSection', () => {
  test('a 2-bar pattern shows 2 bar keys and 16 step keys', () => {
    steps()
    expect(screen.getAllByRole('button', { name: /^Bar \d$/ })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /^Step / })).toHaveLength(16)
  })

  test('clicking a step selects it, counting from the bar in view', async () => {
    const a = steps()
    await userEvent.click(screen.getAllByRole('button', { name: /^Step / })[2])
    expect(a.props.onSelect).toHaveBeenCalledWith(2)
    a.unmount()
    const b = steps({ viewBar: 1 })
    await userEvent.click(screen.getAllByRole('button', { name: /^Step / })[0])
    expect(b.props.onSelect).toHaveBeenCalledWith(16)
  })

  test('the playing step has its lamp lit', () => {
    const { container } = steps({ playing: 5 })
    const lamps = container.querySelectorAll('.steps .lamp')
    expect(lamps[5]).toHaveClass('lit')
    expect(container.querySelectorAll('.steps .lamp.lit')).toHaveLength(1)
  })

  test('a rolling step shows its roll next to its other tweaks', () => {
    const pattern = updateStep(updateStep(emptyPattern(2), 0, { slice: 0, roll: 3 }), 1, { slice: 1, roll: 2, reverse: true })
    const { container } = steps({ pattern })
    const tags = [...container.querySelectorAll('.steps .step')].map((el) => [...el.querySelectorAll('em')].map((e) => e.textContent))
    expect(tags[0]).toEqual(['×3'])
    expect(tags[1]).toEqual(['REV', '×2'])
    expect(tags[2]).toEqual([])
  })

  test('a step with two tags keeps them side by side in one badge', () => {
    const pattern = updateStep(emptyPattern(2), 1, { slice: 1, roll: 2, reverse: true })
    const { container } = steps({ pattern })
    const ems = [...container.querySelectorAll('.steps .step')][1].querySelectorAll('em')
    expect(ems[0].parentElement).toBe(ems[1].parentElement)
    expect(ems[0].parentElement).toHaveClass('tags')
  })

  test('a muted step is marked muted', () => {
    const { container } = steps()
    expect(container.querySelectorAll('.steps .step')[4]).toHaveClass('mute')
  })

  test('the selected step is marked', () => {
    steps({ selected: 0 })
    expect(screen.getAllByRole('button', { name: /^Step / })[0]).toHaveAttribute('aria-pressed', 'true')
  })

  test('no REV, pitch or roll tags while no break is loaded', () => {
    const pattern = updateStep(emptyPattern(2), 1, { slice: 1, roll: 2, reverse: true, pitch: 3 })
    const { container } = steps({ pattern, hasBreak: false })
    expect(container.querySelectorAll('.steps em')).toHaveLength(0)
  })

  test('with no break the step keys are off', () => {
    steps({ hasBreak: false })
    screen.getAllByRole('button', { name: /^Step / }).forEach((b) => expect(b).toBeDisabled())
  })

  test('start and stop', async () => {
    const { props } = steps()
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(props.onPlay).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(props.onStop).toHaveBeenCalled()
  })
})

describe('TransportRow', () => {
  test('REDO is off until there is something to redo, then redoes', async () => {
    const dispatch = vi.fn()
    const { rerender } = render(<TransportRow tempo={170} swing={0.1} current="A" bars={2} canUndo canRedo={false} dispatch={dispatch} />)
    expect(screen.getByRole('button', { name: 'REDO' })).toBeDisabled()
    rerender(<TransportRow tempo={170} swing={0.1} current="A" bars={2} canUndo canRedo dispatch={dispatch} />)
    await userEvent.click(screen.getByRole('button', { name: 'REDO' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'redo' })
  })

  const row = (over: Partial<Parameters<typeof TransportRow>[0]> = {}) => {
    const dispatch = vi.fn()
    render(<TransportRow tempo={170} swing={0.1} current="A" bars={2} canUndo canRedo={false} dispatch={dispatch} {...over} />)
    return dispatch
  }

  test('shows tempo and swing on LEDs', () => {
    row()
    expect(within(screen.getByRole('group', { name: 'Tempo' })).getByRole('img', { name: '170.0' })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Swing' })).getByRole('img', { name: '10' })).toBeInTheDocument()
  })

  test('tempo up asks for one more BPM (the song clamps it)', async () => {
    const dispatch = row({ tempo: 185 })
    await userEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'setTempo', bpm: 186 })
  })

  test('swing up asks for one more percent', async () => {
    const dispatch = row({ swing: 0.3 })
    await userEvent.click(screen.getByRole('button', { name: 'Swing up' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'setSwing', swing: 0.31 })
  })

  test('pattern and bar keys', async () => {
    const dispatch = row()
    expect(screen.getByRole('button', { name: 'Pattern A' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Pattern C' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'setPattern', id: 'C' })
    await userEvent.click(screen.getByRole('button', { name: '4 bars' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'setBars', bars: 4 })
  })

  test('vary sends a seed; undo is off when there is nothing to undo', async () => {
    const dispatch = row({ canUndo: false })
    await userEvent.click(screen.getByRole('button', { name: 'VARY' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'vary', seed: expect.any(Number) })
    expect(screen.getByRole('button', { name: 'UNDO' })).toBeDisabled()
  })
})
