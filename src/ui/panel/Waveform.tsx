import { useEffect, useRef, useState } from 'react'
import { peaks } from '../../audio/analysis/peaks'
import { moveMarker, type BreakInfo, type ChopMode, type Slice, type SliceKind } from '../../model/breakInfo'
import { KIND_WORD } from './labels'
import { Key } from './Key'
import { markerNear, sliceAt, timeToX, xToTime } from './waveGeometry'

const NUM_ROW = 18
const DRAG_SLOP_PX = 3
const GLYPH_ROW = 12

/** The slice's drum, drawn small at the foot of the screen in the same shapes as the step pictograms. */
function drawGlyph(ctx: CanvasRenderingContext2D, kind: SliceKind, x: number, y: number) {
  const r = 4
  ctx.beginPath()
  switch (kind) {
    case 'k':
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      return
    case 's':
      for (let a = 0; a < 4; a++) {
        const t = (a * Math.PI) / 4
        ctx.moveTo(x - r * Math.cos(t), y - r * Math.sin(t))
        ctx.lineTo(x + r * Math.cos(t), y + r * Math.sin(t))
      }
      break
    case 'h':
      ctx.moveTo(x - r, y)
      ctx.lineTo(x + r, y)
      ctx.moveTo(x, y - r)
      ctx.lineTo(x, y + r)
      break
    case 'g':
      ctx.arc(x, y, r - 0.5, 0, Math.PI * 2)
      ctx.moveTo(x - r + 1, y + r - 1)
      ctx.lineTo(x + r - 1, y - r + 1)
      break
    case 'c':
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, 1.5, 0, Math.PI * 2)
      ctx.fill()
      return
  }
  ctx.stroke()
}
const COLORS = {
  bg: '#000',
  trace: '#ffffff',
  mark: '#8a7fa0',
  num: '#b8a9c9',
  sel: 'rgba(31,47,200,.55)',
  led: '#FF4A2E',
}

interface WaveformProps {
  buffer: AudioBuffer
  /** the break mixed to one channel, done once by the app */
  samples: Float32Array
  slices: Slice[]
  selectedSlice: number | null
  playheadSec: number | null
  onPickSlice(i: number): void
  onMoveMarker(boundary: number, time: number): void
}

/** The break drawn on a black screen: white trace, numbered slices, selected slice, playhead. */
export function Waveform({ buffer, samples, slices, selectedSlice, playheadSec, onPickSlice, onMoveMarker }: WaveformProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // the trace only changes with the audio or the screen width, not with the playhead
  const trace = useRef<{ samples: Float32Array; width: number; p: ReturnType<typeof peaks> } | null>(null)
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
    const body = h - top - GLYPH_ROW
    if (selectedSlice !== null && shown[selectedSlice]) {
      const s = shown[selectedSlice]
      const x0 = timeToX(s.start, duration, w)
      ctx.fillStyle = COLORS.sel
      ctx.fillRect(x0, top, timeToX(s.end, duration, w) - x0, body)
    }
    const width = Math.max(1, Math.floor(w))
    if (!trace.current || trace.current.samples !== samples || trace.current.width !== width) {
      trace.current = { samples, width, p: peaks(samples, width) }
    }
    const p = trace.current.p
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
      ctx.strokeStyle = ctx.fillStyle
      ctx.lineWidth = 1.6
      drawGlyph(ctx, s.kind, (x0 + x1) / 2, h - GLYPH_ROW / 2 - 2)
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
      data-help="waveform"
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
const DRUMS: SliceKind[] = ['k', 's', 'h', 'g', 'c']
const two = (n: number) => String(n).padStart(2, '0')

interface WaveWindowProps extends WaveformProps {
  info: BreakInfo
  chop: ChopMode
  onChop(mode: ChopMode): void
  onSetBreakBars(bars: number): void
  onSetKind(index: number, kind: SliceKind): void
}

/** The display window: waveform screen, read line, and the CHOP INTO keys. */
export function WaveWindow({ info, chop, onChop, onSetBreakBars, onSetKind, ...wave }: WaveWindowProps) {
  const at = BAR_STEPS.indexOf(info.bars)
  const picked = wave.selectedSlice
  const kind = picked === null ? undefined : wave.slices[picked]?.kind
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
          <span className="barsel-inline" data-help="break-length">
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
            SLICE <b>{`${picked === null ? '--' : two(picked + 1)} / ${two(wave.slices.length)}${kind ? ` · ${KIND_WORD[kind]}` : ''}`}</b>
          </span>
        </div>
      </div>
      <div className="chops">
        <span className="lab">CHOP INTO</span>
        <div className="chopkeys" data-help="chop">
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
        <span className="lab drumlab">DRUM</span>
        <div className="drums" role="group" aria-label="Drum" data-help="drums">
          {DRUMS.map((d) => (
            <Key
              key={d}
              label={KIND_WORD[d]}
              variant={kind === d ? 'sel' : 'sand'}
              ariaLabel={`Drum: ${KIND_WORD[d].toLowerCase()}`}
              title="What the picked slice is: the grooves use it"
              pressed={kind === d}
              disabled={picked === null || kind === undefined}
              onPress={() => picked !== null && onSetKind(picked, d)}
            />
          ))}
        </div>
      </div>
    </>
  )
}
