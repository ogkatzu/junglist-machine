/** Breaks that ship with the app, so you can start without finding one. Files live in public/breaks/. */
export const STARTER_BREAKS: { label: string; file: string }[] = [
  { label: 'AMEN 165', file: 'amen-165.wav' },
  { label: 'AMEN 170', file: 'amen-170.wav' },
]

/** Where a starter break is served; follows the site's base path (the live site is not at the domain root). */
export function starterUrl(file: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}breaks/${file}`
}
