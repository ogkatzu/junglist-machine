import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { emptyStep } from '../../model/pattern'
import { Fader } from './Fader'
import { SlicePanel } from './SlicePanel'

describe('Fader', () => {
  const setup = (value = 0) => {
    const onChange = vi.fn()
    const onCommit = vi.fn()
    render(<Fader label="PITCH" value={value} min={-12} max={12} step={1} display={String} onChange={onChange} onCommit={onCommit} />)
    return { onChange, onCommit, slider: screen.getByRole('slider', { name: 'PITCH' }) }
  }

  test('arrow up moves one step live, and commits once on key up', () => {
    const { onChange, onCommit, slider } = setup(0)
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    expect(onChange).toHaveBeenCalledWith(1)
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyUp(slider, { key: 'ArrowUp' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(1)
  })

  test('Home goes to the minimum, Page Up jumps 5 steps', () => {
    const { onChange, slider } = setup(0)
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith(-12)
    fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onChange).toHaveBeenLastCalledWith(-7)
  })

  test('reports its value', () => {
    const { slider } = setup(3)
    expect(slider).toHaveAttribute('aria-valuenow', '3')
    expect(slider).toHaveAttribute('aria-valuemin', '-12')
    expect(slider).toHaveAttribute('aria-valuemax', '12')
  })
})

describe('SlicePanel', () => {
  const slice = { start: 1, end: 1.5, kind: 's' as const }

  test('with no step picked it asks you to pick one and the faders are off', () => {
    render(<SlicePanel step={null} stepIndex={null} slice={null} sliceIndex={null} onPatch={vi.fn()} onHear={vi.fn()} onReset={vi.fn()} />)
    expect(screen.getByText('PICK A STEP')).toBeInTheDocument()
    screen.getAllByRole('slider').forEach((s) => expect(s).toHaveAttribute('aria-disabled', 'true'))
  })

  test('names the step, slice and drum, and its keys edit the step', async () => {
    const onPatch = vi.fn()
    const onReset = vi.fn()
    const onHear = vi.fn()
    render(
      <SlicePanel step={{ ...emptyStep(), slice: 2 }} stepIndex={2} slice={slice} sliceIndex={2} onPatch={onPatch} onHear={onHear} onReset={onReset} />,
    )
    expect(screen.getByText(/STEP 1\.3/)).toHaveTextContent('STEP 1.3 · SLICE 03 · SNARE')
    await userEvent.click(screen.getByRole('button', { name: 'BACKWARDS' }))
    expect(onPatch).toHaveBeenCalledWith({ reverse: true })
    await userEvent.click(screen.getByRole('button', { name: 'RESET' }))
    expect(onReset).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'HEAR' }))
    expect(onHear).toHaveBeenCalled()
  })

  test('ROLL cycles the roll and shows it', async () => {
    const onPatch = vi.fn()
    const view = render(
      <SlicePanel step={{ ...emptyStep(), slice: 2, roll: 4 }} stepIndex={2} slice={slice} sliceIndex={2} onPatch={onPatch} onHear={vi.fn()} onReset={vi.fn()} />,
    )
    expect(screen.getByText('ROLL ×4')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ROLL' }))
    expect(onPatch).toHaveBeenLastCalledWith({ roll: 1 })
    view.rerender(<SlicePanel step={{ ...emptyStep(), slice: 2 }} stepIndex={2} slice={slice} sliceIndex={2} onPatch={onPatch} onHear={vi.fn()} onReset={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'ROLL' }))
    expect(onPatch).toHaveBeenLastCalledWith({ roll: 2 })
  })

  test('ROLL is off with no step picked', () => {
    render(<SlicePanel step={null} stepIndex={null} slice={null} sliceIndex={null} onPatch={vi.fn()} onHear={vi.fn()} onReset={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'ROLL' })).toBeDisabled()
  })

  test('volume commits as a fraction', () => {
    const onPatch = vi.fn()
    render(<SlicePanel step={{ ...emptyStep(), slice: 2 }} stepIndex={2} slice={slice} sliceIndex={2} onPatch={onPatch} onHear={vi.fn()} onReset={vi.fn()} />)
    const vol = screen.getByRole('slider', { name: 'VOLUME' })
    fireEvent.keyDown(vol, { key: 'ArrowUp' })
    fireEvent.keyUp(vol, { key: 'ArrowUp' })
    expect(onPatch).toHaveBeenCalledWith({ volume: 0.91 })
  })
})
