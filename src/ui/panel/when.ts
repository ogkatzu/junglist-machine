const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** When a project last changed: TODAY 18:20, 15 DEC, or 3 MAR 2025 for another year. */
export function formatWhen(ts: number, now = Date.now()): string {
  const d = new Date(ts)
  const n = new Date(now)
  if (d.toDateString() === n.toDateString()) return `TODAY ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`
  return d.getFullYear() === n.getFullYear() ? day : `${day} ${d.getFullYear()}`
}
