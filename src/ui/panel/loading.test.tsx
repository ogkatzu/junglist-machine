import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { Cartridge } from './Cartridge'
import { EmptyWindow } from './EmptyWindow'
import { Header } from './Header'

const wav = () => new File(['x'], 'amen.wav', { type: 'audio/wav' })

describe('Cartridge', () => {
  test('with no break: NO BREAK label and EJECT is disabled', () => {
    render(<Cartridge breakName={null} onLoadFile={vi.fn()} onEject={vi.fn()} />)
    expect(screen.getByText('NO BREAK')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'EJECT' })).toBeDisabled()
  })

  test('choosing a file loads it', async () => {
    const onLoadFile = vi.fn()
    render(<Cartridge breakName={null} onLoadFile={onLoadFile} onEject={vi.fn()} />)
    const f = wav()
    await userEvent.upload(screen.getByLabelText('Choose a break file'), f)
    expect(onLoadFile).toHaveBeenCalledWith(f)
  })

  test('with a break: shows its name and EJECT works', async () => {
    const onEject = vi.fn()
    render(<Cartridge breakName="AMEN" onLoadFile={vi.fn()} onEject={onEject} />)
    expect(screen.getByText('AMEN')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'EJECT' }))
    expect(onEject).toHaveBeenCalled()
  })
})

describe('EmptyWindow', () => {
  test('invites you to drop a break and shows an error', () => {
    render(<EmptyWindow error="x went wrong" onLoadFile={vi.fn()} onStarter={vi.fn()} />)
    expect(screen.getByText(/Drop a drum break here to start/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('x went wrong')
  })

  test('dropping a file loads it', () => {
    const onLoadFile = vi.fn()
    render(<EmptyWindow error={null} onLoadFile={onLoadFile} onStarter={vi.fn()} />)
    const f = wav()
    fireEvent.drop(screen.getByTestId('drop-target'), { dataTransfer: { files: [f] } })
    expect(onLoadFile).toHaveBeenCalledWith(f)
  })

  test('offers the starter breaks', () => {
    const onStarter = vi.fn()
    render(<EmptyWindow error={null} onLoadFile={vi.fn()} onStarter={onStarter} />)
    expect(screen.getByText('or start with:')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'AMEN 170' }))
    expect(onStarter).toHaveBeenCalledWith('amen-170.wav')
  })
})

describe('Header', () => {
  test('nameplate, project name, and stages for later phases disabled', () => {
    render(<Header projectName="Untitled" saveStatus="saved" onProjects={vi.fn()} view="steps" onView={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Junglist Machine' })).toBeInTheDocument()
    expect(screen.getByText('UNTITLED ▾')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'CHOP+GROOVE' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'BASS' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'PADS' })).toBeDisabled()
  })
})
