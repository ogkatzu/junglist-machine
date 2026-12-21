import { clampTempo, createSong, setTempo } from './song'

describe('createSong', () => {
  test('has genre defaults: 170 BPM, subtle swing, A minor', () => {
    expect(createSong()).toMatchObject({
      version: 1,
      name: 'Untitled',
      tempo: 170,
      swing: 0.1,
      key: { root: 'A', scale: 'natural-minor' },
    })
  })

  test('starts with no break, 16 slices and empty 2-bar patterns A, B and C', () => {
    const s = createSong()
    expect(s.break).toBeNull()
    expect(s.chop).toBe(16)
    expect(s.slices).toEqual([])
    expect(s.current).toBe('A')
    for (const id of ['A', 'B', 'C'] as const) {
      expect(s.patterns[id].steps).toHaveLength(32)
      expect(s.patterns[id].steps.every((st) => st.slice === null)).toBe(true)
    }
  })

  test('survives a JSON round trip unchanged', () => {
    expect(JSON.parse(JSON.stringify(createSong('x')))).toEqual(createSong('x'))
  })
})

describe('clampTempo', () => {
  test('clamps to the 150–185 range', () => {
    expect(clampTempo(200)).toBe(185)
    expect(clampTempo(90)).toBe(150)
  })

  test('falls back to 170 for non-finite input', () => {
    expect(clampTempo(NaN)).toBe(170)
    expect(clampTempo(Infinity)).toBe(170)
  })

  test('rounds to one decimal', () => {
    expect(clampTempo(172.345)).toBe(172.3)
  })
})

describe('setTempo', () => {
  test('returns a new song with a clamped tempo and leaves the original alone', () => {
    const s = createSong()
    expect(setTempo(s, 300).tempo).toBe(185)
    expect(s.tempo).toBe(170)
  })
})

describe('createSong bass', () => {
  test('starts with an empty bass lane and the default mix', () => {
    const s = createSong()
    expect(s.bass.current).toBe('A')
    for (const id of ['A', 'B', 'C'] as const) expect(s.bass.patterns[id]).toEqual({ bars: 2, notes: [] })
    expect(s.mix.bass.volume).toBe(0.8)
    expect(s.mix.break.volume).toBe(0.8)
  })
})
