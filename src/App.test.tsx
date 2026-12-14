import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import App from './App'

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {}),
    stop: vi.fn(),
    setTempo: vi.fn(),
    isPlaying: () => false,
  }),
}))

test('shows the title, a Play button and the tempo at 170', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Jungelist Machine' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  expect(screen.getByLabelText('Tempo')).toHaveValue(170)
})
