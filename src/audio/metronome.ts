/** 4/4: the first beat of each bar gets the accent. */
export function isAccent(beatIndex: number): boolean {
  return beatIndex % 4 === 0
}
