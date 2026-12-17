import { afterEach, expect, test, vi } from 'vitest'
import { downloadBlob, safeFileName } from './download'

test('characters a file name cannot hold become dashes', () => {
  expect(safeFileName('a/b', 'P')).toBe('a-b')
  expect(safeFileName('x:y*z?', 'P')).toBe('x-y-z-')
})

test('a blank name, or one of only bad characters, falls back to the project name', () => {
  expect(safeFileName('  ', 'P')).toBe('P')
  expect(safeFileName('???', 'Proj')).toBe('Proj')
  expect(safeFileName('', '')).toBe('Untitled')
})

test('Hebrew names are kept', () => {
  expect(safeFileName('ג׳ונגל', 'P')).toBe('ג׳ונגל')
})

afterEach(() => vi.useRealTimers())

test('downloadBlob clicks an in-page link and frees it after 30 s', () => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:x') as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
  let seen: { name: string; inPage: boolean } | null = null
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    seen = { name: this.download, inPage: document.body.contains(this) }
  })
  downloadBlob(new Blob(['x']), 'Tune.wav')
  expect(seen).toEqual({ name: 'Tune.wav', inPage: true })
  vi.advanceTimersByTime(29999)
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
  click.mockRestore()
})
