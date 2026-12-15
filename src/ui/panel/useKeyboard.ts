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
}

/** Two rows of eight pads: 1-8 are slices 1-8, Q-I are slices 9-16. */
export const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i']

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/** The panel's keyboard: Space play/stop, Cmd/Ctrl+Z undo, +Shift redo, Delete clear, M mute, ←/→ move, 1-8 and Q-I hear slices. */
export function useKeyboard(handlers: KeyHandlers): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return
    const mod = e.metaKey || e.ctrlKey
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault() // also stops a focused button from "clicking" on Space
      if (!e.repeat) handlers.togglePlay() // holding Space down is one press
      return
    }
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
    else if (e.key === 'm' || e.key === 'M') handlers.muteSelected()
    else if (e.key === 'ArrowLeft' && !inSlider) handlers.selectPrev()
    else if (e.key === 'ArrowRight' && !inSlider) handlers.selectNext()
    else if (!inSlider && !e.repeat && PAD_KEYS.includes(e.key.toLowerCase())) handlers.hearSlice(PAD_KEYS.indexOf(e.key.toLowerCase()))
    else return
    e.preventDefault()
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
