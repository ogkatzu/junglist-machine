import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'

const fake = vi.hoisted(() => ({ decode: vi.fn() }))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: vi.fn(async () => {}),
    stop: vi.fn(),
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    onStep: vi.fn(() => () => {}),
    decode: fake.decode,
  }),
}))

import { fakeAudioBuffer } from './test/fakeAudio'

test('shows the title, a Play button and the tempo at 170', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Junglist Machine' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  expect(screen.getByLabelText('Tempo')).toHaveValue(170)
})

test('a failed load shows the error and keeps the break that was loaded', async () => {
  const user = userEvent.setup()
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  fake.decode.mockRejectedValueOnce(new Error('EncodingError'))
  render(<App />)
  const input = screen.getByLabelText('Choose a break file')
  await user.upload(input, new File(['x'], 'amen.wav', { type: 'audio/wav' }))
  const label = () => document.querySelector('.clabel b')?.textContent
  await waitFor(() => expect(label()).toBe('AMEN'))
  await user.upload(input, new File(['x'], 'notes.txt', { type: 'audio/wav' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("That file isn't audio we can read")
  expect(label()).toBe('AMEN')
})
