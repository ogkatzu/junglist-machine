import { entryById, type HelpEntry } from './content'

/** The tag SHOW ME looks for: PROJECTS entries point at the project name key, since that's where PROJECTS opens. */
export function targetId(e: HelpEntry): string {
  return e.view === 'projects' ? 'project' : e.id
}

/** the control on the panel, outside HELP itself */
export function findTarget(root: ParentNode, id: string): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>(`[data-help="${id}"]`)].find((el) => !el.closest('[data-help-exempt]')) ?? null
}

/** every place the control shows on the panel (a group can be tagged once per row), outside HELP itself */
export function findTargets(root: ParentNode, id: string): HTMLElement[] {
  // hidden file inputs carry the tag for the coverage check, but there is nothing to see
  return [...root.querySelectorAll<HTMLElement>(`[data-help="${id}"]`)].filter((el) => !el.closest('[data-help-exempt]') && !el.classList.contains('sr-only'))
}

/** Whether every control in these places is resting (disabled), like the grooves before a break is loaded. */
export function allResting(els: HTMLElement[]): boolean {
  const controls = els.flatMap((el) => [...(el.matches('button, input') ? [el] : []), ...el.querySelectorAll('button, input')]) as (HTMLButtonElement | HTMLInputElement)[]
  return controls.length > 0 && controls.every((c) => c.disabled)
}

/** The first entry whose control is on screen, else the first entry. */
export function pickEntry(ids: string[], root: ParentNode): HelpEntry {
  const entries = ids.map((id) => entryById(id)).filter((e): e is HelpEntry => e !== undefined)
  return entries.find((e) => findTarget(root, targetId(e))) ?? entries[0]
}

/** Whether the entry's control is on screen right now. */
export function isShown(e: HelpEntry, root: ParentNode = document): boolean {
  return findTarget(root, targetId(e)) !== null
}
