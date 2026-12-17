import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { Key } from './Key'
import { Led } from './Led'
import { Chassis } from './Chassis'
import { Fader } from './Fader'
import { fireEvent } from '@testing-library/react'

describe('Key', () => {
  test('lit lamp when lamp is true', () => {
    const { container } = render(<Key label="A" lamp={true} />)
    expect(container.querySelector('.lamp.lit')).not.toBeNull()
  })

  test('Key with help puts data-help on its wrapper', () => {
    render(<Key label="X" help="vary" />)
    expect(screen.getByRole('button', { name: 'X' }).closest('[data-help]')).toHaveAttribute('data-help', 'vary')
  })

  test('unlit lamp when lamp is false', () => {
    const { container } = render(<Key label="A" lamp={false} />)
    expect(container.querySelector('.lamp')).not.toBeNull()
    expect(container.querySelector('.lamp.lit')).toBeNull()
  })

  test('no lamp when lamp is not given', () => {
    const { container } = render(<Key label="A" />)
    expect(container.querySelector('.lamp')).toBeNull()
  })

  test('pressed sets aria-pressed', () => {
    render(<Key label="A" pressed />)
    expect(screen.getByRole('button', { name: 'A' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('click calls onPress once', async () => {
    const onPress = vi.fn()
    render(<Key label="A" onPress={onPress} />)
    await userEvent.click(screen.getByRole('button', { name: 'A' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  test('disabled key does not call onPress', async () => {
    const onPress = vi.fn()
    render(<Key label="A" disabled onPress={onPress} />)
    const btn = screen.getByRole('button', { name: 'A' })
    expect(btn).toBeDisabled()
    await userEvent.click(btn)
    expect(onPress).not.toHaveBeenCalled()
  })

  test('ariaLabel names a key with only an under-label', () => {
    render(<Key under="PLAY" ariaLabel="Start" />)
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
    expect(screen.getByText('PLAY')).toBeInTheDocument()
  })
})

describe('Led', () => {
  test('reads its text and shows unlit 8s behind it', () => {
    const { container } = render(<Led text="170.0" />)
    expect(screen.getByLabelText('170.0')).toBeInTheDocument()
    expect(container.querySelector('.ghost')?.textContent).toBe('888.8')
  })
})

describe('Chassis', () => {
  test('renders children and four corner screws', () => {
    const { container } = render(<Chassis><p>inside</p></Chassis>)
    expect(screen.getByText('inside')).toBeInTheDocument()
    expect(container.querySelectorAll('.chassis > .screw')).toHaveLength(4)
  })
})

describe('Fader', () => {
  test('an interrupted drag commits where it was and lets go', () => {
    const onCommit = vi.fn()
    render(<Fader label="VOLUME" value={50} min={0} max={100} step={1} display={String} onChange={() => {}} onCommit={onCommit} />)
    const track = screen.getByRole('slider', { name: 'VOLUME' })
    track.getBoundingClientRect = () => ({ left: 0, top: 0, width: 20, height: 100, right: 20, bottom: 100, x: 0, y: 0, toJSON() {} })
    fireEvent.pointerDown(track, { clientY: 20, pointerId: 1 })
    fireEvent.pointerCancel(track, { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledWith(80)
    expect(track).toHaveAttribute('aria-valuenow', '50')
  })
})
