import { useEffect, useEffectEvent } from 'react'

export interface KeyHandlers {
  togglePlay(): void
  undo(): void
  redo(): void
  clearSelected(): void
  muteSelected(): void
  selectPrev(): void
  selectNext(): void
  /** a pad key: hear slice i (0-based) */
  hearSlice(i: number): void
  /** ? opens and closes HELP */
  toggleHelp?(): void
}

/** all: every shortcut. help: HELP is open, so only Space and ? act. off: something else sits over the panel, like PROJECTS. */
export type KeyMode = 'all' | 'help' | 'off'

/** Two rows of eight pads by key position (so any keyboard layout works): 1-8 are slices 1-8, Q-I are slices 9-16. */
export const PAD_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI']

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/** The panel's keyboard: Space play/stop, Cmd/Ctrl+Z undo, +Shift redo, Delete clear, M mute, ←/→ move, 1-8 and Q-I hear slices, ? HELP. */
export function useKeyboard(handlers: KeyHandlers, mode: KeyMode = 'all'): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    // off while something sits over the panel, like PROJECTS
    if (mode === 'off' || isTypingTarget(e.target)) return
    const mod = e.metaKey || e.ctrlKey
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault() // also stops a focused button from "clicking" on Space
      if (!e.repeat) handlers.togglePlay() // holding Space down is one press
      return
    }
    // ? by key position, with or without Shift, so any keyboard layout works
    if (e.code === 'Slash' && !mod && !e.altKey) {
      e.preventDefault()
      if (!e.repeat) handlers.toggleHelp?.()
      return
    }
    // with HELP open, only Space and ? reach the panel
    if (mode === 'help') return
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) handlers.redo()
      else handlers.undo()
      return
    }
    if (mod || e.altKey) return
    // arrows inside a slider move the fader, not the selection
    const inSlider = e.target instanceof HTMLElement && e.target.getAttribute('role') === 'slider'
    if (e.key === 'Delete' || e.key === 'Backspace') handlers.clearSelected()
    else if (e.code === 'KeyM') handlers.muteSelected()
    else if (e.key === 'ArrowLeft' && !inSlider) handlers.selectPrev()
    else if (e.key === 'ArrowRight' && !inSlider) handlers.selectNext()
    else if (!inSlider && !e.repeat && PAD_KEYS.includes(e.code)) handlers.hearSlice(PAD_KEYS.indexOf(e.code))
    else return
    e.preventDefault()
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
