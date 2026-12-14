import { useEffect, useEffectEvent } from 'react'

export interface KeyHandlers {
  togglePlay(): void
  undo(): void
  redo(): void
  clearSelected(): void
  muteSelected(): void
  selectPrev(): void
  selectNext(): void
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/** The panel's keyboard: Space play/stop, Cmd/Ctrl+Z undo, +Shift redo, Delete clear, M mute, ←/→ move. */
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
    else return
    e.preventDefault()
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
