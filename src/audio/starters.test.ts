import { STARTER_BREAKS, starterUrl } from './starters'

test('two starter breaks, named as the cartridge will read them', () => {
  expect(STARTER_BREAKS).toEqual([
    { label: 'AMEN 165', file: 'amen-165.wav' },
    { label: 'AMEN 170', file: 'amen-170.wav' },
  ])
})

test('starter URLs follow the site base path', () => {
  expect(starterUrl('amen-165.wav', '/junglist-machine/')).toBe('/junglist-machine/breaks/amen-165.wav')
  expect(starterUrl('amen-170.wav', '/')).toBe('/breaks/amen-170.wav')
})
