import { useCallback, useEffect, useRef, useState } from 'react'
import { createSong, type Song } from '../model/song'
import type { ProjectStore } from '../storage/store'

/** off: the browser refused storage, so nothing is being kept */
export type SaveStatus = 'saved' | 'saving' | 'off'

const FRESH = JSON.stringify(createSong())

/**
 * Writes the song about `ms` after the last change, and at once when the page is hidden or the
 * project changes. A project is only written once it differs from a fresh song, so opening the
 * app never fills the list with empty projects. markSaved tells it a song came from the store as is.
 */
export function useAutosave(store: ProjectStore | null | undefined, projectId: string | null, song: Song, ms = 1000) {
  const [status, setStatus] = useState<SaveStatus>('saved')
  const pending = useRef<{ id: string; song: Song } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSaved = useRef<Song | null>(null)
  const written = useRef(new Set<string>())
  // a part of the open project failed to store, so a later song write alone does not make it SAVED
  const partFailed = useRef(false)

  const write = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const p = pending.current
    if (!p || !store) return
    pending.current = null
    written.current.add(p.id)
    store
      .save(p.id, p.song)
      .then(() => store.setLast(p.id))
      .then(() => {
        if (!pending.current) setStatus(partFailed.current ? 'off' : 'saved')
      })
      .catch(() => setStatus('off'))
  }, [store])

  /** Something that belongs to the project (like its break audio) failed to store: say so. */
  const fail = useCallback(() => {
    partFailed.current = true
    setStatus('off')
  }, [])
  /** That part has now been stored after all, or another project was opened. */
  const recover = useCallback(() => {
    partFailed.current = false
    setStatus((st) => (st === 'off' && !pending.current ? 'saved' : st))
  }, [])

  /** Drops a write still waiting for this project, as when it is deleted. */
  const cancel = useCallback((id: string) => {
    if (pending.current?.id !== id) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    pending.current = null
    setStatus('saved')
  }, [])

  const markSaved = useCallback((id: string, saved: Song) => {
    written.current.add(id)
    lastSaved.current = saved
  }, [])

  useEffect(() => {
    if (!store || !projectId) return
    // a write still waiting for the project we just left goes out now
    if (pending.current && pending.current.id !== projectId) write()
    if (song === lastSaved.current) return
    if (!written.current.has(projectId) && JSON.stringify(song) === FRESH) return
    lastSaved.current = song
    pending.current = { id: projectId, song }
    setStatus('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(write, ms)
  }, [store, projectId, song, ms, write])

  useEffect(() => {
    const onHide = () => write()
    const onVis = () => {
      if (document.visibilityState === 'hidden') write()
    }
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [write])

  return { status: store === null ? ('off' as const) : status, markSaved, flush: write, cancel, fail, recover }
}
