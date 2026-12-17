/** how long a download link stays valid: some browsers cancel if its URL goes too soon */
const DOWNLOAD_URL_MS = 30000

/** The name with characters a file can't hold swapped for '-'; a blank result falls back to `fallback`. */
export function safeFileName(name: string, fallback: string): string {
  const safe = name.replace(/[\\/:*?"<>|]/g, '-').trim()
  if (/[^-\s]/.test(safe)) return safe
  return fallback === '' ? 'Untitled' : safeFileName(fallback, '')
}

/** Saves the blob as a download named fileName. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  // some browsers only download a link that is in the page
  a.style.display = 'none'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_MS)
}
