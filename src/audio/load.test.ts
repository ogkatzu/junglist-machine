import { vi } from 'vitest'
import { fakeAudioBuffer } from '../test/fakeAudio'
import { BreakLoadError, analyseBreak, breakNameFromFile, decodeBreakFile } from './load'

const fileOfSize = (bytes: number, name = 'amen.wav') => {
  const f = new File(['x'], name, { type: 'audio/wav' })
  Object.defineProperty(f, 'size', { value: bytes })
  return f
}

test('a file over 50 MB is refused in plain words', async () => {
  const decode = vi.fn()
  const p = decodeBreakFile(fileOfSize(51 * 1024 * 1024), decode)
  await expect(p).rejects.toBeInstanceOf(BreakLoadError)
  await expect(p).rejects.toThrow('That file is too big. Try a break under 50 MB.')
  expect(decode).not.toHaveBeenCalled()
})

test('a file that does not decode is refused in plain words', async () => {
  const p = decodeBreakFile(fileOfSize(1000), () => Promise.reject(new Error('EncodingError')))
  await expect(p).rejects.toThrow("That file isn't audio we can read. Try a WAV, AIFF or MP3.")
})

test('a good file decodes to its audio', async () => {
  const buf = fakeAudioBuffer(new Float32Array(44100))
  const r = await decodeBreakFile(fileOfSize(1000), () => Promise.resolve(buf))
  expect(r.audio).toBe(buf)
})

test('the file bytes stay whole after decoding, which may consume its copy', async () => {
  const f = new File([new Uint8Array([1, 2, 3, 4])], 'a.wav', { type: 'audio/wav' })
  const buf = fakeAudioBuffer(new Float32Array(44100))
  const r = await decodeBreakFile(f, async (b) => {
    structuredClone(b, { transfer: [b] }) // detach, as decodeAudioData does
    return buf
  })
  expect(Array.from(new Uint8Array(r.bytes))).toEqual([1, 2, 3, 4])
})

test('a whole song is refused in plain words', async () => {
  const long = { duration: 95 } as AudioBuffer
  await expect(decodeBreakFile(fileOfSize(1000), () => Promise.resolve(long))).rejects.toThrow(
    "That's longer than a break. Try a file under 30 seconds.",
  )
})

test('a nearly empty file is refused in plain words', async () => {
  const tiny = { duration: 0.0004 } as AudioBuffer
  await expect(decodeBreakFile(fileOfSize(1000), () => Promise.resolve(tiny))).rejects.toThrow('That file is too short to be a break.')
})

test('a 7.03 s break is read as 4 bars at 136.6 BPM in 16 slices', async () => {
  const { info, slices } = await analyseBreak(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))), 'AMEN', 'abc123')
  expect(info).toEqual({ name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6, id: 'abc123' })
  expect(slices).toHaveLength(16)
  slices.forEach((s) => expect(['k', 's', 'h', 'g', 'c']).toContain(s.kind))
})

test('the break name comes from the file name', () => {
  expect(breakNameFromFile('amen-brother_break.wav')).toBe('AMEN BROTHER BREAK')
  expect(breakNameFromFile('.wav')).toBe('BREAK')
})
