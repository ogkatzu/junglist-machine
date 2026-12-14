import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

const fake = vi.hoisted(() => {
  let nextId = 0
  const active = new Set<number>()
  const transport = {
    bpm: { value: 120 },
    position: 0 as number | string,
    start: vi.fn(),
    stop: vi.fn(),
    scheduleRepeat: vi.fn(() => { const id = nextId++; active.add(id); return id }),
    clear: vi.fn((id: number) => { active.delete(id) }),
  }
  const synth = { triggerAttackRelease: vi.fn(), toDestination: vi.fn(), dispose: vi.fn() }
  synth.toDestination.mockReturnValue(synth)
  return { transport, synth, active }
})

vi.mock('tone', () => ({
  start: () => Promise.resolve(),
  getTransport: () => fake.transport,
  Synth: vi.fn(function () { return fake.synth }),
}))

import App from './App'

test('under StrictMode, pressing Play leaves exactly one click schedule', async () => {
  const user = userEvent.setup()
  render(<StrictMode><App /></StrictMode>)
  await user.click(screen.getByRole('button', { name: 'Play' }))
  expect(fake.active.size).toBe(1)
})
