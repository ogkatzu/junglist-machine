import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { chopEqual } from '../../model/breakInfo'
import { fakeAudioBuffer } from '../../test/fakeAudio'
import { WaveWindow } from './Waveform'
import { markerNear, sliceAt, timeToX, xToTime } from './waveGeometry'

describe('wave geometry', () => {
  test('time and x convert both ways', () => {
    expect(timeToX(2, 8, 800)).toBe(200)
    expect(xToTime(200, 8, 800)).toBe(2)
  })

  test('finds the slice under a time', () => {
    expect(sliceAt(0.3, chopEqual(4, 4))).toBe(0)
    expect(sliceAt(3.5, chopEqual(4, 4))).toBe(3)
    expect(sliceAt(9, chopEqual(4, 4))).toBe(-1)
  })

  test('finds a marker within 6 px', () => {
    expect(markerNear(101, chopEqual(4, 4), 4, 400)).toBe(1)
    expect(markerNear(150, chopEqual(4, 4), 4, 400)).toBe(-1)
  })
})

describe('WaveWindow', () => {
  const slices = chopEqual(7.03, 16).map((s) => ({ ...s, kind: 's' as const }))
  const setup = (bars = 4, selectedSlice: number | null = 2) => {
    const props = {
      buffer: fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))),
      samples: new Float32Array(Math.round(7.03 * 44100)),
      info: { name: 'AMEN', durationSec: 7.03, bars, originalTempo: 136.6 },
      slices,
      chop: 16 as const,
      selectedSlice,
      playheadSec: null,
      onPickSlice: vi.fn(),
      onMoveMarker: vi.fn(),
      onChop: vi.fn(),
      onSetBreakBars: vi.fn(),
      onSetKind: vi.fn(),
    }
    render(<WaveWindow {...props} />)
    return props
  }

  test('labels the waveform with its slice count and reads out the break', () => {
    setup()
    expect(screen.getByRole('img', { name: 'Break waveform, 16 slices' })).toBeInTheDocument()
    expect(screen.getByText('136.6 BPM')).toBeInTheDocument()
    expect(screen.getByText('03 / 16 · SNARE')).toBeInTheDocument()
  })

  test('reads out the drum the picked slice is heard as, and lights its DRUM key', () => {
    setup()
    expect(screen.getByText('03 / 16 · SNARE')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Drum: snare' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Drum: kick' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('a DRUM key sets the picked slice to that drum', async () => {
    const p = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Drum: kick' }))
    expect(p.onSetKind).toHaveBeenCalledWith(2, 'k')
  })

  test('the DRUM keys wait for a slice to be picked', () => {
    setup(4, null)
    for (const d of ['kick', 'snare', 'hat', 'ghost', 'crash']) expect(screen.getByRole('button', { name: `Drum: ${d}` })).toBeDisabled()
  })

  test('HITS chops by hits', async () => {
    const p = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Chop by hits' }))
    expect(p.onChop).toHaveBeenCalledWith('hits')
  })

  test('the current chop has its lamp lit', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Chop into 16' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('longer break length goes 4 → 8 bars', async () => {
    const p = setup(4)
    await userEvent.click(screen.getByRole('button', { name: 'Break is longer' }))
    expect(p.onSetBreakBars).toHaveBeenCalledWith(8)
  })

  const rect = { left: 0, top: 0, width: 1600, height: 200, right: 1600, bottom: 200, x: 0, y: 0, toJSON() {} }

  test('a click right next to a marker picks the slice and does not move the marker', () => {
    const p = setup()
    const canvas = screen.getByRole('img', { name: 'Break waveform, 16 slices' })
    canvas.getBoundingClientRect = () => rect
    // marker 1 sits at x = 100 (1600 px / 16)
    fireEvent.pointerDown(canvas, { clientX: 103, clientY: 50, pointerId: 1 })
    fireEvent.pointerUp(canvas, { clientX: 103, clientY: 50, pointerId: 1 })
    expect(p.onMoveMarker).not.toHaveBeenCalled()
    expect(p.onPickSlice).toHaveBeenCalledWith(1)
  })

  test('dragging a marker moves it once, on release', () => {
    const p = setup()
    const canvas = screen.getByRole('img', { name: 'Break waveform, 16 slices' })
    canvas.getBoundingClientRect = () => rect
    fireEvent.pointerDown(canvas, { clientX: 101, clientY: 50, pointerId: 1 })
    fireEvent.pointerMove(canvas, { clientX: 140, clientY: 50, pointerId: 1 })
    fireEvent.pointerUp(canvas, { clientX: 140, clientY: 50, pointerId: 1 })
    expect(p.onMoveMarker).toHaveBeenCalledTimes(1)
    expect(p.onMoveMarker.mock.calls[0][0]).toBe(1)
    expect(p.onMoveMarker.mock.calls[0][1]).toBeCloseTo((140 / 1600) * 7.03)
    expect(p.onPickSlice).not.toHaveBeenCalled()
  })

  test('cannot go past 8 bars', () => {
    setup(8)
    expect(screen.getByRole('button', { name: 'Break is longer' })).toBeDisabled()
  })
})
