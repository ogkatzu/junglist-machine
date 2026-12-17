import { useRef, useState } from 'react'
import { Led } from './Led'

export interface FaderProps {
  /** the help entry id this fader is explained by */
  help?: string
  label: string
  value: number
  min: number
  max: number
  step: number
  display(v: number): string
  /** live while dragging or holding a key */
  onChange(v: number): void
  /** once, when the drag or key press ends */
  onCommit(v: number): void
  disabled?: boolean
}

const TICKS = Array.from({ length: 11 }, (_, k) => k * 10)

/** A vertical hardware fader with an LED readout above it. Keyboard: arrows, Page Up/Down, Home/End. */
export function Fader({ label, value, min, max, step, display, onChange, onCommit, disabled = false, help }: FaderProps) {
  const [live, setLive] = useState<number | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const shown = live ?? value
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const fix = (v: number) => Math.round(v * 1000) / 1000

  const move = (v: number) => {
    const next = fix(snap(v))
    setLive(next)
    onChange(next)
  }
  const commit = () => {
    if (live !== null) onCommit(live)
    setLive(null)
  }
  const fromPointer = (clientY: number) => {
    const r = track.current?.getBoundingClientRect()
    if (!r || r.height === 0) return
    move(min + (1 - (clientY - r.top) / r.height) * (max - min))
  }
  const pos = (shown - min) / (max - min || 1)

  return (
    <div className="fader" data-help={help}>
      <div className="ro">
        <Led text={display(shown)} size={22} />
      </div>
      <div
        ref={track}
        className="ftrack"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={shown}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={display(shown)}
        aria-disabled={disabled}
        aria-orientation="vertical"
        onKeyDown={(e) => {
          if (disabled) return
          const by: Record<string, number> = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 5 * step, PageDown: -5 * step }
          if (e.key in by) move(shown + by[e.key])
          else if (e.key === 'Home') move(min)
          else if (e.key === 'End') move(max)
          else return
          e.preventDefault()
        }}
        onKeyUp={() => !disabled && commit()}
        onBlur={() => !disabled && commit()}
        onPointerDown={(e) => {
          if (disabled) return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          fromPointer(e.clientY)
        }}
        onPointerMove={(e) => {
          if (!disabled && live !== null && e.buttons) fromPointer(e.clientY)
        }}
        onPointerUp={() => !disabled && commit()}
        onPointerCancel={() => !disabled && commit()}
        onLostPointerCapture={() => !disabled && commit()}
      >
        <div className="fscale l">{TICKS.map((b) => <i key={b} style={{ bottom: `${b}%` }} />)}</div>
        <div className="slot" />
        <div className="fcap" style={{ bottom: `calc(${(pos * 100).toFixed(1)}% - 14px)` }} />
        <div className="fscale r">{TICKS.map((b) => <i key={b} style={{ bottom: `${b}%` }} />)}</div>
      </div>
      <span className="flab">{label}</span>
    </div>
  )
}
