/** -1 dBFS: loud, with a hair of room so players don't clip on playback */
const TARGET_PEAK = 10 ** (-1 / 20)
/** a near-silent render is boosted at most this much, so it doesn't turn into loud noise */
const MAX_GAIN = 10 ** (24 / 20)

/** Scales the channels in place so the loudest sample sits at -1 dBFS. Returns the gain used; silence stays silent. */
export function normalize(channels: Float32Array[]): number {
  let peak = 0
  for (const ch of channels) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]))
  if (peak === 0) return 1
  const gain = Math.min(TARGET_PEAK / peak, MAX_GAIN)
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= gain
  return gain
}

/** A 16-bit PCM WAV file of the channels, interleaved. */
export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const count = channels.length
  const frames = channels[0]?.length ?? 0
  const dataSize = frames * count * 2
  const v = new DataView(new ArrayBuffer(44 + dataSize))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + dataSize, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, count, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * count * 2, true)
  v.setUint16(32, count * 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, dataSize, true)
  let at = 44
  for (let f = 0; f < frames; f++) {
    for (const ch of channels) {
      const x = Math.max(-1, Math.min(1, ch[f]))
      // round half away from zero, so 0.5 lands on 16384
      const n = x < 0 ? -Math.round(-x * 32768) : Math.round(x * 32767)
      v.setInt16(at, n, true)
      at += 2
    }
  }
  return v.buffer
}
