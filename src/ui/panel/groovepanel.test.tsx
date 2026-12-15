import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { GROOVES } from '../../model/grooves'
import { GroovePanel } from './GroovePanel'

describe('GroovePanel', () => {
  test('shows the eight grooves in order, titled GROOVES', () => {
    render(<GroovePanel current={null} disabled={false} onPick={vi.fn()} />)
    expect(screen.getByText('GROOVES')).toBeInTheDocument()
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(GROOVES.map((g) => g.name))
    for (const g of GROOVES) expect(screen.getByText(g.key)).toBeInTheDocument()
  })

  test('pressing a groove reports it', async () => {
    const onPick = vi.fn()
    render(<GroovePanel current={null} disabled={false} onPick={onPick} />)
    await userEvent.click(screen.getByRole('button', { name: 'Halftime' }))
    expect(onPick).toHaveBeenCalledWith('half')
  })

  test('the current groove is lit', () => {
    render(<GroovePanel current="ghost" disabled={false} onPick={vi.fn()} />)
    for (const b of screen.getAllByRole('button')) {
      expect(b).toHaveAttribute('aria-pressed', b.getAttribute('aria-label') === 'Ghost roller' ? 'true' : 'false')
    }
  })

  test('all keys are off without a break', () => {
    render(<GroovePanel current={null} disabled onPick={vi.fn()} />)
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled()
  })
})
