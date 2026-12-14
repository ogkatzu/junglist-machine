import { useReducer } from 'react'
import { createSong, type Song } from '../model/song'
import { initHistory } from './history'
import { songReducer, type SongAction } from './songReducer'

export function useSong(): { song: Song; dispatch(a: SongAction): void; canUndo: boolean; canRedo: boolean } {
  const [h, dispatch] = useReducer(songReducer, undefined, () => initHistory(createSong()))
  return { song: h.present, dispatch, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}
