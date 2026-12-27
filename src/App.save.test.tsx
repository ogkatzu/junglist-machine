import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { chopEqual } from './model/breakInfo'
import { createSong, type Song } from './model/song'
import { emptyPattern, updateStep } from './model/pattern'
import { decodeProject, encodeProject } from './storage/projectFile'
import { memoryStore, type ProjectStore } from './storage/store'
import { fakeAudioBuffer } from './test/fakeAudio'

const fake = vi.hoisted(() => ({ decode: vi.fn(), stop: vi.fn(), play: vi.fn(async () => {}) }))

vi.mock('./audio/engine', () => ({
  createToneEngine: () => ({
    play: fake.play,
    stop: fake.stop,
    setTempo: vi.fn(),
    isPlaying: () => false,
    setBreak: vi.fn(),
    setSong: vi.fn(),
    audition: vi.fn(async () => {}),
    auditionBass: vi.fn(async () => {}),
    setBassSample: vi.fn(),
    tune: vi.fn(async () => {}),
    onStep: () => () => {},
    decode: fake.decode,
    setMode: vi.fn(),
    onEnd: () => () => {},
  }),
}))

const status = () => screen.getByLabelText('Save status')
const tempo = () => screen.getByRole('group', { name: 'Tempo' })

const savedSong = (): Song => ({
  ...createSong('Saved Tune'),
  tempo: 174,
  break: { name: 'AMEN', durationSec: 7.03, bars: 4, originalTempo: 136.6, id: 'a1' },
  slices: chopEqual(7.03, 16).map((s, i) => ({ ...s, kind: i === 0 ? 'k' : 's', ...(i === 0 ? { manual: true as const } : {}) })),
  patterns: { A: updateStep(emptyPattern(2), 0, { slice: 0 }), B: emptyPattern(2), C: emptyPattern(2) },
})

beforeEach(() => {
  fake.decode.mockReset()
  fake.stop.mockClear()
  fake.play.mockClear()
})
afterEach(() => vi.useRealTimers())

test('nothing is written until the song differs from a fresh one', async () => {
  const store = memoryStore()
  const save = vi.spyOn(store, 'save')
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  await act(() => new Promise((r) => setTimeout(r, 1200)))
  expect(save).not.toHaveBeenCalled()
})

test('an edit is saved about a second later, SAVING then SAVED', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const store = memoryStore()
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(status()).toHaveTextContent('SAVING')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1100)
  })
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  const [meta] = await store.list()
  expect((await store.load(meta.id))!.tempo).toBe(171)
  expect(await store.getLast()).toBe(meta.id)
})

test('a page being hidden writes the pending edit at once', async () => {
  const store = memoryStore()
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  act(() => {
    window.dispatchEvent(new Event('pagehide'))
  })
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
})

test('on start, the last project opens with its break and slices', async () => {
  const store = memoryStore()
  await store.save('p1', savedSong())
  await store.putAudio('a1', new Uint8Array([1, 2, 3]).buffer, 'audio/wav')
  await store.setLast('p1')
  fake.decode.mockResolvedValue(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App store={Promise.resolve(store)} />)
  await screen.findByRole('img', { name: 'Break waveform, 16 slices' })
  expect(screen.getByText('SAVED TUNE ▾')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: '174.0' })).toBeInTheDocument()
  // the saved hand-set drum is kept, not guessed again
  expect(screen.getByRole('button', { name: /^Step 1: slice 01, kick/ })).toBeInTheDocument()
})

test('a store that refuses shows NOT SAVED and the app still works', async () => {
  render(<App store={Promise.reject(new Error('no storage'))} />)
  await waitFor(() => expect(status()).toHaveTextContent('NOT SAVED'))
  fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
  expect(screen.getByRole('img', { name: '171.0' })).toBeInTheDocument()
  expect(tempo()).toBeInTheDocument()
})

test('loading a break keeps its file bytes in the store', async () => {
  const store: ProjectStore = memoryStore()
  const put = vi.spyOn(store, 'putAudio')
  fake.decode.mockResolvedValueOnce(fakeAudioBuffer(new Float32Array(Math.round(7.03 * 44100))))
  render(<App store={Promise.resolve(store)} />)
  await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
  await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([9, 9])], 'amen.wav', { type: 'audio/wav' }))
  await waitFor(() => expect(put).toHaveBeenCalled())
  const [id, bytes, type] = put.mock.calls[0]
  expect(id).toMatch(/^[0-9a-f]{64}$/)
  expect(new Uint8Array(bytes)).toEqual(new Uint8Array([9, 9]))
  expect(type).toBe('audio/wav')
})

const BREAK_LEN = Math.round(7.03 * 44100)
const amenBuffer = () => fakeAudioBuffer(new Float32Array(BREAK_LEN))
const openPanel = (name: string) => fireEvent.click(screen.getByRole('button', { name: `Projects: ${name}` }))
const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })
const nameKey = () => screen.getByRole('button', { name: /^Projects: / })

/** a store holding SAVED TUNE (open last, with its break audio) and an older OTHER at 160 BPM */
async function twoProjects() {
  const store = memoryStore()
  const now = vi.spyOn(Date, 'now')
  now.mockReturnValue(1000)
  await store.save('p2', { ...createSong('Other'), tempo: 160 })
  now.mockReturnValue(2000)
  await store.save('p1', savedSong())
  now.mockRestore()
  await store.putAudio('a1', new Uint8Array([1, 2, 3]).buffer, 'audio/wav')
  await store.setLast('p1')
  fake.decode.mockResolvedValue(amenBuffer())
  render(<App store={Promise.resolve(store)} />)
  await screen.findByText('SAVED TUNE ▾')
  return store
}

describe('PROJECTS panel', () => {
  test('opening another project stops playback and clears undo', async () => {
    await twoProjects()
    fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getByRole('button', { name: 'UNDO' })).toBeEnabled()
    openPanel('SAVED TUNE')
    fireEvent.click(await screen.findByRole('button', { name: /^OTHER/ }))
    await screen.findByText('OTHER ▾')
    expect(fake.stop).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'UNDO' })).toBeDisabled()
    expect(screen.getByRole('img', { name: '160.0' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('the edit made just before switching is kept', async () => {
    const store = await twoProjects()
    fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
    openPanel('SAVED TUNE')
    fireEvent.click(await screen.findByRole('button', { name: /^OTHER/ }))
    await screen.findByText('OTHER ▾')
    await waitFor(async () => expect((await store.load('p1'))!.tempo).toBe(175))
  })

  test('NEW starts UNTITLED, and nothing is written until it changes', async () => {
    const store = await twoProjects()
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'NEW' }))
    await screen.findByText('UNTITLED ▾')
    await act(() => new Promise((r) => setTimeout(r, 1200)))
    expect(await store.list()).toHaveLength(2)
  })

  test('RENAME changes the name and it is saved', async () => {
    const store = await twoProjects()
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'RENAME' }))
    const box = screen.getByRole('textbox', { name: 'Project name' })
    fireEvent.change(box, { target: { value: 'Night Bus' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(nameKey()).toHaveTextContent('NIGHT BUS ▾')
    await waitFor(async () => expect((await store.load('p1'))!.name).toBe('Night Bus'), { timeout: 2000 })
  })

  test('DUPLICATE adds a COPY and opens it', async () => {
    const store = await twoProjects()
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'DUPLICATE' }))
    await waitFor(() => expect(nameKey()).toHaveTextContent('SAVED TUNE COPY ▾'))
    const names = (await store.list()).map((m) => m.name)
    expect(names).toContain('Saved Tune COPY')
    expect(names).toContain('Saved Tune')
    expect(row('SAVED TUNE COPY')).toHaveAttribute('aria-current', 'true')
  })

  test('DELETE asks first, then opens the newest project left', async () => {
    const store = await twoProjects()
    fireEvent.click(screen.getByRole('button', { name: 'Tempo up' }))
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'DELETE' }))
    fireEvent.click(screen.getByRole('button', { name: 'SURE?' }))
    await screen.findByText('OTHER ▾')
    // the edit still waiting to be written must not bring it back
    await act(() => new Promise((r) => setTimeout(r, 1200)))
    expect((await store.list()).map((m) => m.id)).toEqual(['p2'])
    expect(await store.getAudio('a1')).toBeNull()
  })

  test('deleting the only project starts a fresh one', async () => {
    const store = memoryStore()
    await store.save('p1', createSong('Solo'))
    await store.setLast('p1')
    render(<App store={Promise.resolve(store)} />)
    await screen.findByText('SOLO ▾')
    openPanel('SOLO')
    fireEvent.click(screen.getByRole('button', { name: 'DELETE' }))
    fireEvent.click(screen.getByRole('button', { name: 'SURE?' }))
    await screen.findByText('UNTITLED ▾')
    expect(await store.list()).toEqual([])
  })

  test('EXPORT FILE downloads <name>.jungle with the song and the break', async () => {
    await twoProjects()
    let blob: Blob | null = null
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b
      return 'blob:x'
    }) as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'EXPORT FILE' }))
    const box = screen.getByRole('textbox', { name: 'Export file name' })
    fireEvent.change(box, { target: { value: 'Tape: Side A' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('Tape- Side A.jungle')
    expect(screen.getByRole('button', { name: 'Projects: SAVED TUNE' })).toBeInTheDocument()
    const out = await decodeProject(await blob!.text())
    expect(out.song.tempo).toBe(174)
    expect(new Uint8Array(out.audio!.bytes)).toEqual(new Uint8Array([1, 2, 3]))
    click.mockRestore()
  })

  test('IMPORT FILE opens a good file as a new project', async () => {
    const store = await twoProjects()
    const text = encodeProject({ ...savedSong(), name: 'From Friend', tempo: 168 }, { bytes: new Uint8Array([7, 7]).buffer, type: 'audio/wav' })
    openPanel('SAVED TUNE')
    fireEvent.change(screen.getByLabelText('Choose a project file'), { target: { files: [new File([text], 'friend.jungle')] } })
    await screen.findByText('FROM FRIEND ▾')
    expect(screen.getByRole('img', { name: '168.0' })).toBeInTheDocument()
    expect((await store.list()).map((m) => m.name)).toContain('From Friend')
    const opened = (await store.list()).find((m) => m.name === 'From Friend')!
    const id = (await store.load(opened.id))!.break!.id!
    expect(new Uint8Array((await store.getAudio(id))!.bytes)).toEqual(new Uint8Array([7, 7]))
  })

  test('a bad file shows a plain message and changes nothing', async () => {
    const store = await twoProjects()
    openPanel('SAVED TUNE')
    fireEvent.change(screen.getByLabelText('Choose a project file'), { target: { files: [new File(['nope'], 'x.jungle')] } })
    expect(await screen.findByText("That isn't a Junglist Machine project file.")).toBeInTheDocument()
    expect(nameKey()).toHaveTextContent('SAVED TUNE ▾')
    expect(await store.list()).toHaveLength(2)
  })

  test('Esc closes the panel; shortcuts are off while it is open', async () => {
    await twoProjects()
    openPanel('SAVED TUNE')
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
    expect(fake.play).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('with storage refused, the panel says so and EXPORT FILE still carries the break', async () => {
    fake.decode.mockResolvedValue(amenBuffer())
    render(<App store={Promise.reject(new Error('no storage'))} />)
    await waitFor(() => expect(status()).toHaveTextContent('NOT SAVED'))
    await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([5, 6])], 'amen.wav', { type: 'audio/wav' }))
    await screen.findByRole('img', { name: /Break waveform/ })
    let blob: Blob | null = null
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b
      return 'blob:x'
    }) as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    openPanel('UNTITLED')
    expect(screen.getByText("This browser isn't keeping your work. Use EXPORT FILE to keep a copy.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'EXPORT FILE' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Export file name' }), { key: 'Enter' })
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(new Uint8Array((await decodeProject(await blob!.text())).audio!.bytes)).toEqual(new Uint8Array([5, 6]))
    click.mockRestore()
  })
})

describe('saving that fails is never shown as SAVED', () => {
  test('a break whose audio cannot be stored reads NOT SAVED', async () => {
    const store = memoryStore()
    store.putAudio = vi.fn(() => Promise.reject(new Error('quota')))
    fake.decode.mockResolvedValue(amenBuffer())
    render(<App store={Promise.resolve(store)} />)
    await waitFor(() => expect(status()).toHaveTextContent('SAVED'))
    await userEvent.upload(screen.getByLabelText('Choose a break file'), new File([new Uint8Array([1])], 'amen.wav', { type: 'audio/wav' }))
    await waitFor(() => expect(status()).toHaveTextContent('NOT SAVED'), { timeout: 2500 })
  })

  test('an import that cannot be saved reads NOT SAVED', async () => {
    const store = await twoProjects()
    store.save = vi.fn(() => Promise.reject(new Error('quota')))
    const text = encodeProject({ ...createSong('Backup'), tempo: 168 }, null)
    openPanel('SAVED TUNE')
    fireEvent.change(screen.getByLabelText('Choose a project file'), { target: { files: [new File([text], 'b.jungle')] } })
    await screen.findByText('BACKUP ▾')
    await waitFor(() => expect(status()).toHaveTextContent('NOT SAVED'), { timeout: 2500 })
  })

  test('an import whose break audio cannot be stored reads NOT SAVED', async () => {
    const store = await twoProjects()
    store.putAudio = vi.fn(() => Promise.reject(new Error('quota')))
    const text = encodeProject({ ...savedSong(), name: 'Backup' }, { bytes: new Uint8Array([4, 4]).buffer, type: 'audio/wav' })
    openPanel('SAVED TUNE')
    fireEvent.change(screen.getByLabelText('Choose a project file'), { target: { files: [new File([text], 'b.jungle')] } })
    await screen.findByText('BACKUP ▾')
    await act(() => new Promise((r) => setTimeout(r, 1200)))
    expect(status()).toHaveTextContent('NOT SAVED')
  })

  test('EXPORT FILE keeps the download link alive long enough for every browser', async () => {
    await twoProjects()
    URL.createObjectURL = vi.fn(() => 'blob:x') as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn()
    let attached = false
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      attached = document.body.contains(this)
    })
    openPanel('SAVED TUNE')
    fireEvent.click(screen.getByRole('button', { name: 'EXPORT FILE' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Export file name' }), { key: 'Enter' })
    await waitFor(() => expect(click).toHaveBeenCalled())
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(attached).toBe(true)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    click.mockRestore()
  })
})
