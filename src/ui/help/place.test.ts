import { afterEach, expect, test, vi } from 'vitest'
import { loadHelpPlace, saveHelpPlace } from './place'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

test('loadHelpPlace defaults to guide and the first area', () => {
  expect(loadHelpPlace()).toEqual({ tab: 'guide', area: 'header' })
})

test('round-trips a saved place', () => {
  saveHelpPlace({ tab: 'controls', area: 'grooves', entry: 'grooves' })
  expect(loadHelpPlace()).toEqual({ tab: 'controls', area: 'grooves', entry: 'grooves' })
})

test('loadHelpPlace falls back on bad data', () => {
  for (const bad of ['{nope', JSON.stringify({ tab: 'weird', area: 'grooves' }), JSON.stringify({ tab: 'controls', area: 'gone' }), JSON.stringify(42), 'null']) {
    localStorage.setItem('jm.help', bad)
    expect(loadHelpPlace(), bad).toEqual({ tab: 'guide', area: 'header' })
  }
})

test('an entry that no longer exists is dropped', () => {
  localStorage.setItem('jm.help', JSON.stringify({ tab: 'controls', area: 'grooves', entry: 'gone' }))
  expect(loadHelpPlace()).toEqual({ tab: 'controls', area: 'grooves' })
})

test('a throwing localStorage is ignored', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('refused')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('refused')
  })
  expect(loadHelpPlace()).toEqual({ tab: 'guide', area: 'header' })
  expect(() => saveHelpPlace({ tab: 'controls', area: 'slice' })).not.toThrow()
})
