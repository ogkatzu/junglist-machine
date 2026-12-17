import { describe, expect, test } from 'vitest'
import { AREAS, BANNED_WORDS, GUIDE, entryById } from './content'

const all = AREAS.flatMap((a) => a.entries)

describe('help content', () => {
  test('every entry id is unique', () => {
    const ids = all.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('areas are in panel order', () => {
    expect(AREAS.map((a) => a.id)).toEqual(['header', 'cartridge', 'waveform', 'slice', 'tempo', 'pattern', 'grooves', 'steps', 'arrange', 'export', 'projects', 'keyboard'])
  })

  test('every entry has text of 1–220 characters with no banned word', () => {
    const texts = [...all.map((e) => [e.id, e.text] as const), ...GUIDE.map((s) => [s.name, s.text] as const)]
    for (const [id, text] of texts) {
      expect(text.length, id).toBeGreaterThan(0)
      expect(text.length, id).toBeLessThanOrEqual(220)
      for (const w of BANNED_WORDS) expect(new RegExp(`\\b${w}\\b`, 'i').test(text), `${id}: ${w}`).toBe(false)
    }
  })

  test('the banned list catches jargon', () => {
    expect(BANNED_WORDS).toEqual(expect.arrayContaining(['quantize', 'ADSR', 'bus', 'envelope', 'sample rate']))
  })

  test('every entry shows at least one key look', () => {
    for (const e of all) expect(e.keys.length, e.id).toBeGreaterThan(0)
  })

  test('GUIDE has LOAD, CHOP, GROOVE, ARRANGE, EXPORT and every show id is a real entry outside KEYBOARD', () => {
    expect(GUIDE.map((s) => s.name)).toEqual(['LOAD', 'CHOP', 'GROOVE', 'ARRANGE', 'EXPORT'])
    const keyboard = new Set(AREAS.find((a) => a.id === 'keyboard')!.entries.map((e) => e.id))
    for (const s of GUIDE) {
      expect(s.show.length).toBeGreaterThan(0)
      for (const id of s.show) {
        expect(entryById(id), id).toBeDefined()
        expect(keyboard.has(id), id).toBe(false)
      }
    }
    expect(GUIDE[0].show).toEqual(['starters', 'load'])
  })

  test('entries in arrange, export and projects carry their view', () => {
    for (const [area, view] of [['arrange', 'arrange'], ['export', 'export'], ['projects', 'projects']] as const)
      for (const e of AREAS.find((a) => a.id === area)!.entries) expect(e.view, e.id).toBe(view)
    for (const id of ['step-keys', 'bar-rows', 'bar-keys']) expect(entryById(id)?.view).toBe('steps')
  })

  test('KEYBOARD has no SHOW ME', () => {
    expect(AREAS.find((a) => a.id === 'keyboard')!.noShowMe).toBe(true)
  })

  test('copy matches what the panel does', () => {
    // VARY keeps only the first hit of each bar and the kicks on the beat (model/vary.ts isProtected)
    expect(entryById('vary')!.text).not.toMatch(/snare/i)
    // a step press only picks the step; a slice then goes on it
    expect(GUIDE[2].text).toMatch(/then a slice/i)
  })

  test('entryById finds an entry and returns undefined for an unknown id', () => {
    expect(entryById('grooves')?.name).toBe('GROOVES')
    expect(entryById('nope')).toBeUndefined()
  })
})
