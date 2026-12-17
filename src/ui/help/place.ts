import { AREAS } from './content'

/** Where HELP was left: the tab, the CONTROLS area, and the entry SHOW ME came from. */
export interface HelpPlace {
  tab: 'guide' | 'controls'
  area: string
  entry?: string
}

const KEY = 'jm.help'
const START: HelpPlace = { tab: 'guide', area: AREAS[0].id }

/** The place HELP was left at, or GUIDE and the first area when nothing usable is kept. */
export function loadHelpPlace(): HelpPlace {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return { ...START }
    const { tab, area, entry } = raw as Record<string, unknown>
    const found = AREAS.find((a) => a.id === area)
    if ((tab !== 'guide' && tab !== 'controls') || !found) return { ...START }
    const place: HelpPlace = { tab, area: found.id }
    if (typeof entry === 'string' && found.entries.some((e) => e.id === entry)) place.entry = entry
    return place
  } catch {
    return { ...START }
  }
}

export function saveHelpPlace(place: HelpPlace): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(place))
  } catch {
    // a browser that refuses storage just opens HELP on GUIDE next time
  }
}
