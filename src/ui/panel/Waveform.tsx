import { useEffect, useMemo, useRef, useState } from 'react'
import { mono } from '../../audio/load'
import { peaks } from '../../audio/analysis/peaks'
import { moveMarker, type BreakInfo, type ChopMode, type Slice } from '../../model/breakInfo'
import { Key } from './Key'
import { markerNear, sliceAt, timeToX, xToTime } from './waveGeometry'

const NUM_ROW = 18
const DRAG_SLOP_PX = 3
const COLORS = { bg: '#000', trace: '#ffffff', mark: '#8a7fa0', num: '#b8a9c9', sel: 'rgba(31,47,200,.55)', led: '#FF4A2E' }

interface WaveformProps {
  buffer: AudioBuffer
  slices: Slice[]
  selectedSlice: number | null
  playheadSec: number | null
  onPickSlice(i: number): void
  onMoveMarker(boundary: number, time: number): void
}

/** The break drawn on a black screen: white trace, numbered slices, selected slice, playhead. */
export function Waveform({ buffer, slices, selectedSlice, playheadSec, onPickSlice, onMoveMarker }: WaveformProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const samples = useMemo(() => mono(buffer), [buffer])
  const [drag, setDrag] = useState<{ boundary: number; time: number } | null>(null)
  const press = useRef<{ x: number; boundary: number } | null>(null)
  const duration = buffer.duration
  const shown = drag ? moveMarker(slices, drag.boundary, drag.time) : slices

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = el.clientWidth
    const h = el.clientHeight
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = COLORS.bg
    ctx.fillRect(0, 0, w, h)
    const top = NUM_ROW
    const body = h - top
    if (selectedSlice !== null && shown[selectedSlice]) {
      const s = shown[selectedSlice]
      const x0 = timeToX(s.start, duration, w)
      ctx.fillStyle = COLORS.sel
      ctx.fillRect(x0, top, timeToX(s.end, duration, w) - x0, body)
    }
    const p = peaks(samples, Math.max(1, Math.floor(w)))
    let max = 0
    for (let i = 0; i < p.max.length; i++) max = Math.max(max, p.max[i], -p.min[i])
    const scale = max > 0 ? (body * 0.46) / max : 0
    const mid = top + body / 2
    ctx.strokeStyle = COLORS.trace
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x < p.max.length; x++) {
      ctx.moveTo(x + 0.5, mid - p.max[x] * scale)
      ctx.lineTo(x + 0.5, mid - p.min[x] * scale + 1)
    }
    ctx.stroke()
    ctx.strokeStyle = COLORS.mark
    ctx.setLineDash([2, 4])
    ctx.beginPath()
    for (let i = 1; i < shown.length; i++) {
      const x = Math.round(timeToX(shown[i].start, duration, w)) + 0.5
      ctx.moveTo(x, top)
      ctx.lineTo(x, h)
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = "500 11px 'IBM Plex Mono', monospace"
    ctx.textAlign = 'center'
    shown.forEach((s, i) => {
      const x0 = timeToX(s.start, duration, w)
      const x1 = timeToX(s.end, duration, w)
      if (x1 - x0 < 18 && i % 2 === 1) return
      ctx.fillStyle = i === selectedSlice ? COLORS.led : COLORS.num
      ctx.fillText(String(i + 1).padStart(2, '0'), (x0 + x1) / 2, 12)
    })
    if (playheadSec !== null) {
      const x = timeToX(playheadSec, duration, w)
      ctx.strokeStyle = COLORS.led
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, top)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
  }, [samples, shown, selectedSlice, playheadSec, duration])

  const posOf = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, w: r.width || 1 }
  }

  return (
    <canvas
      ref={canvas}
      className="wave"
      role="img"
      aria-label={`Break waveform, ${slices.length} slices`}
      onPointerDown={(e) => {
        const { x, w } = posOf(e)
        e.currentTarget.setPointerCapture?.(e.pointerId)
        press.current = { x, boundary: markerNear(x, slices, duration, w) }
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (!p || p.boundary === -1) return
        const { x, w } = posOf(e)
        // a marker only moves once the pointer really travels; a click near it picks the slice
        if (!drag && Math.abs(x - p.x) <= DRAG_SLOP_PX) return
        setDrag({ boundary: p.boundary, time: xToTime(x, duration, w) })
      }}
      onPointerUp={(e) => {
        const p = press.current
        press.current = null
        if (drag) {
          onMoveMarker(drag.boundary, drag.time)
        } else if (p) {
          const i = sliceAt(xToTime(p.x, duration, posOf(e).w), slices)
          if (i !== -1) onPickSlice(i)
        }
        setDrag(null)
      }}
      onPointerCancel={() => {
        press.current = null
        setDrag(null)
      }}
    />
  )
}

const BAR_STEPS = [1, 2, 4, 8]
const CHOPS: ChopMode[] = [8, 16, 32, 'hits']
const two = (n: number) => String(n).padStart(2, '0')

interface WaveWindowProps extends WaveformProps {
  info: BreakInfo
  chop: ChopMode
  onChop(mode: ChopMode): void
  onSetBreakBars(bars: number): void
}

/** The display window: waveform screen, read line, and the CHOP INTO keys. */
export function WaveWindow({ info, chop, onChop, onSetBreakBars, ...wave }: WaveWindowProps) {
  const at = BAR_STEPS.indexOf(info.bars)
  return (
    <>
      <div className="bezel">
        <div className="screen">
          <Waveform {...wave} />
        </div>
        <div className="readline">
          <span>
            BREAK <b>{info.name}</b>
          </span>
          <span className="barsel-inline">
            LENGTH
            <button type="button" className="mini" aria-label="Break is shorter" disabled={at <= 0} onClick={() => onSetBreakBars(BAR_STEPS[at - 1])}>
              ◀
            </button>
            <b>{info.bars} BARS</b>
            <button
              type="button"
              className="mini"
              aria-label="Break is longer"
              disabled={at === -1 || at >= BAR_STEPS.length - 1}
              onClick={() => onSetBreakBars(BAR_STEPS[at + 1])}
            >
              ▶
            </button>
          </span>
          <span>
            ORIGINAL <b>{info.originalTempo} BPM</b>
          </span>
          <span>
            SLICE <b>{wave.selectedSlice === null ? '--' : two(wave.selectedSlice + 1)} / {two(wave.slices.length)}</b>
          </span>
        </div>
      </div>
      <div className="chops">
        <span className="lab">CHOP INTO</span>
        {CHOPS.map((c) => (
          <Key
            key={c}
            under={c === 'hits' ? 'HITS' : String(c)}
            ariaLabel={c === 'hits' ? 'Chop by hits' : `Chop into ${c}`}
            lamp={chop === c}
            pressed={chop === c}
            onPress={() => onChop(c)}
          />
        ))}
      </div>
    </>
  )
}
