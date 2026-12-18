import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { emptyArrangement, paintBars, setLoop, setSection, toggleLoop, type Arrangement } from '../../model/arrangement'
import { emptyPattern, type PatternId, type Pattern } from '../../model/pattern'
import { defaultBass, defaultMix } from '../../model/bass'
import { ArrangeSection } from './ArrangeSection'

const patterns = (): Record<PatternId, Pattern> => ({ A: emptyPattern(2), B: emptyPattern(1), C: emptyPattern(4) })

function setup(arrangement: Arrangement = emptyArrangement(), over: Partial<Parameters<typeof ArrangeSection>[0]> = {}) {
  const props = {
    arrangement,
    patterns: patterns(),
    current: 'A' as PatternId,
    bassPatterns: defaultBass().patterns,
    bassCurrent: 'B' as PatternId,
    mix: defaultMix(),
    lane: 'break' as const,
    onLane: vi.fn(),
    onMix: vi.fn(),
    playingBar: null,
    isPlaying: false,
    help: null,
    onPaint: vi.fn(),
    onClear: vi.fn(),
    onSection: vi.fn(),
    onLoop: vi.fn(),
    onToggleLoop: vi.fn(),
    onPlay: vi.fn(),
    onStop: vi.fn(),
    ...over,
  }
  const view = render(<ArrangeSection {...props} />)
  return { props, view }
}
const slot = (bar: number) => screen.getByRole('button', { name: new RegExp(`^Bar ${bar}: `) })
const press = (el: Element) => {
  fireEvent.pointerDown(el)
  fireEvent.pointerUp(window)
}

test('128 slots in 4 rows of 32, numbered 1, 33, 65, 97', () => {
  const { view } = setup()
  expect(screen.getAllByRole('button', { name: /^Bar \d+: / })).toHaveLength(128)
  expect([...view.container.querySelectorAll('.anum')].map((n) => n.textContent)).toEqual(['1', '33', '65', '97'])
  expect(slot(5)).toHaveAccessibleName('Bar 5: empty')
})

test('a slot names what it plays: the pattern and its bar', () => {
  setup(paintBars(paintBars(emptyArrangement(), 4, 4, 'A', 2), 0, 0, 'B', 1))
  expect(slot(5)).toHaveAccessibleName('Bar 5: A1')
  expect(slot(6)).toHaveAccessibleName('Bar 6: A2')
  expect(slot(6)).toHaveTextContent('A2')
  expect(slot(1)).toHaveAccessibleName('Bar 1: B')
})

test('a slot shows what plays after its pattern got shorter', () => {
  const p = patterns()
  p.A = emptyPattern(2)
  setup({ ...emptyArrangement(), slots: emptyArrangement().slots.map((_, i) => (i === 0 ? { pattern: 'A', bar: 3 } : null)) }, { patterns: p })
  expect(slot(1)).toHaveAccessibleName('Bar 1: A2')
})

test('pressing an empty slot paints from there', () => {
  const { props } = setup()
  press(slot(5))
  expect(props.onPaint).toHaveBeenCalledWith('break', 4, 4)
})

test('a drag paints once, from the first slot to the last', () => {
  const { props } = setup()
  fireEvent.pointerDown(slot(1))
  fireEvent.pointerOver(slot(2), { buttons: 1 })
  fireEvent.pointerOver(slot(3), { buttons: 1 })
  fireEvent.pointerUp(window)
  expect(props.onPaint).toHaveBeenCalledTimes(1)
  expect(props.onPaint).toHaveBeenCalledWith('break', 0, 2)
})

test('pressing or dragging from a slot of the current pattern clears', () => {
  const { props } = setup(paintBars(emptyArrangement(), 0, 3, 'A', 2))
  press(slot(2))
  expect(props.onClear).toHaveBeenCalledWith('break', 1, 1)
  fireEvent.pointerDown(slot(1))
  fireEvent.pointerOver(slot(4), { buttons: 1 })
  fireEvent.pointerUp(window)
  expect(props.onClear).toHaveBeenLastCalledWith('break', 0, 3)
  expect(props.onPaint).not.toHaveBeenCalled()
})

test('a slot of another pattern is painted over', () => {
  const { props } = setup(paintBars(emptyArrangement(), 0, 0, 'B', 1))
  press(slot(1))
  expect(props.onPaint).toHaveBeenCalledWith('break', 0, 0)
})

test('a cancelled drag changes nothing', () => {
  const { props } = setup()
  fireEvent.pointerDown(slot(1))
  fireEvent.pointerOver(slot(3), { buttons: 1 })
  fireEvent.pointerCancel(window)
  fireEvent.pointerUp(window)
  expect(props.onPaint).not.toHaveBeenCalled()
})

test('the keyboard can paint too (Enter on a slot)', () => {
  const { props } = setup()
  fireEvent.click(slot(7), { detail: 0 })
  expect(props.onPaint).toHaveBeenCalledWith('break', 6, 6)
})

test('the label cell above a bar cycles its section', () => {
  const { props } = setup(setSection(emptyArrangement(), 16, 'drop'))
  fireEvent.click(screen.getByRole('button', { name: 'Section at bar 9: none' }))
  expect(props.onSection).toHaveBeenCalledWith(8, 'intro')
  fireEvent.click(screen.getByRole('button', { name: 'Section at bar 17: DROP' }))
  expect(props.onSection).toHaveBeenLastCalledWith(16, 'breakdown')
  expect(screen.getByText('DROP')).toBeInTheDocument()
})

test('dragging along the loop row sets the loop range', () => {
  const { props, view } = setup()
  const cell = (bar: number) => view.container.querySelector(`.aloop [data-bar="${bar - 1}"]`)!
  fireEvent.pointerDown(cell(5))
  fireEvent.pointerOver(cell(8), { buttons: 1 })
  fireEvent.pointerUp(window)
  expect(props.onLoop).toHaveBeenCalledWith(4, 8)
})

test('the LOOP key toggles, its lamp lit while the loop is on', () => {
  const { props, view } = setup(toggleLoop(setLoop(emptyArrangement(), 0, 4)))
  fireEvent.click(screen.getByRole('button', { name: 'LOOP' }))
  expect(props.onToggleLoop).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'LOOP' })).toHaveAttribute('aria-pressed', 'true')
  expect(view.container.querySelectorAll('.aloop .in')).toHaveLength(4)
})

test('the playing bar is lit', () => {
  const { view } = setup(emptyArrangement(), { playingBar: 9 })
  expect(slot(10)).toHaveClass('on')
  // both lanes of the playing bar
  expect(view.container.querySelectorAll('.aslot.on')).toHaveLength(2)
  expect(screen.getByRole('button', { name: /^Bass bar 10: / })).toHaveClass('on')
})

test('help, START and STOP', () => {
  const { props } = setup(emptyArrangement(), { help: 'Paint some bars with A, B or C first.' })
  expect(screen.getByText('Paint some bars with A, B or C first.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  expect(props.onPlay).toHaveBeenCalled()
  expect(props.onStop).toHaveBeenCalled()
})

test('a drag whose release was lost is dropped, not committed by a later click', () => {
  const { props } = setup()
  fireEvent.pointerDown(slot(1))
  // the button came up outside the window: the pointer moves back in with no button held
  fireEvent.pointerOver(slot(3), { buttons: 0 })
  fireEvent.pointerUp(window)
  expect(props.onPaint).not.toHaveBeenCalled()
})

test('leaving the window mid-drag drops the drag', () => {
  const { props } = setup()
  fireEvent.pointerDown(slot(1))
  fireEvent.blur(window)
  fireEvent.pointerUp(window)
  expect(props.onPaint).not.toHaveBeenCalled()
})

const bassSlot = (bar: number) => screen.getByRole('button', { name: new RegExp(`^Bass bar ${bar}: `) })

describe('lanes', () => {
  test('each bar line has a BREAK row and a BASS row', () => {
    setup()
    expect(screen.getAllByRole('button', { name: /^Bass bar \d+: / })).toHaveLength(128)
  })

  test('painting on the BASS row paints the bass lane and makes it active', () => {
    const { props } = setup()
    press(bassSlot(3))
    expect(props.onPaint).toHaveBeenCalledWith('bass', 2, 2)
    expect(props.onLane).toHaveBeenCalledWith('bass')
  })

  test('a bass bar showing the current bass pattern clears; it reads the bass patterns', () => {
    const a = paintBars(emptyArrangement(), 0, 0, 'B', 2, 'bass')
    const { props } = setup(a)
    expect(bassSlot(1)).toHaveAccessibleName('Bass bar 1: B1')
    expect(slot(1)).toHaveAccessibleName('Bar 1: empty')
    press(bassSlot(1))
    expect(props.onClear).toHaveBeenCalledWith('bass', 0, 0)
  })

  test('a drag stays on the row it started on', () => {
    const { props } = setup()
    fireEvent.pointerDown(bassSlot(1))
    fireEvent.pointerOver(slot(3), { buttons: 1 })
    fireEvent.pointerOver(bassSlot(2), { buttons: 1 })
    fireEvent.pointerUp(window)
    expect(props.onPaint).toHaveBeenCalledWith('bass', 0, 1)
  })

  test('MUTE, SOLO and VOLUME per lane', () => {
    const mix = { ...defaultMix(), bass: { volume: 0.8, mute: true, solo: false } }
    const { props } = setup(emptyArrangement(), { mix })
    const mute = screen.getByRole('button', { name: 'Mute BASS' })
    expect(mute).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(mute)
    expect(props.onMix).toHaveBeenCalledWith('bass', { mute: false })
    fireEvent.click(screen.getByRole('button', { name: 'Solo BREAK' }))
    expect(props.onMix).toHaveBeenCalledWith('break', { solo: true })
    const vol = screen.getByRole('slider', { name: 'BASS VOLUME' })
    expect(vol).toHaveAttribute('aria-valuenow', '80')
    fireEvent.keyDown(vol, { key: 'ArrowDown' })
    fireEvent.keyUp(vol, { key: 'ArrowDown' })
    expect(props.onMix).toHaveBeenCalledWith('bass', { volume: 0.79 })
  })

  test('pressing a lane name makes it active', () => {
    const { props } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'BASS lane' }))
    expect(props.onLane).toHaveBeenCalledWith('bass')
  })
})
