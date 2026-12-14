import { isAccent } from './metronome'

test('the first beat of every 4/4 bar is accented', () => {
  expect([0, 4, 8].map(isAccent)).toEqual([true, true, true])
  expect([1, 2, 3, 5].map(isAccent)).toEqual([false, false, false, false])
})
