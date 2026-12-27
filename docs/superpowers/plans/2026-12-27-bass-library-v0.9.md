# Bass Library (v0.9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-stored library of the owner's own bass one-shots, tuned once by ear, played from the BASS note screen like an old sampler, next to the built-in 808 SUB.

**Architecture:** The song refers to its bass sound by id (`'808-sub'` or a sample's SHA-256). A new IndexedDB store keeps the library (name, home note, fine, last fader values); audio bytes stay in the existing `audio` store. `bassVoice.ts` gains a sampler voice behind the same `BassVoice` interface, so live (`engine.ts`) and export (`render.ts`) share it. A `useBassLibrary` hook owns loading, decoding, tuning and removal; the BASS screen's top row becomes SOUND list / BASS VOICE / TUNE.

**Tech Stack:** Vite, React 19, TypeScript, Tone.js (context only; the voice is plain Web Audio), Vitest + Testing Library (jsdom), fake-indexeddb, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-27-bass-library-v0.9-design.md` (read it first; it is the source of every value below). Mockup: `.superpowers/brainstorm/88943-1798130501/content/sound-library.html`, option A.

## Global Constraints

- Never commit, bundle, fixture or test with the owner's samples (`samples-inbox/` is gitignored). Tests use generated signals only (`src/test/fakeAudio.ts`, `src/audio/analysis/testSignals.ts`).
- Model is pure (`src/model/`: no React, Tone, DOM). Every song edit is a `SongAction` through `songReducer`. UI and App talk to `AudioEngine`, never Tone. Anything from IndexedDB or a file goes through `src/model/sanitize.ts`.
- 808 SUB must sound exactly as in v0.8 (same chain, no filter; GLIDE seconds preserved).
- Panel copy: plain words, ALL CAPS labels, no "root", "pitch", "cents", "ADSR", "sample rate". Exact labels: SOUND, UP, DOWN, LOAD, REMOVE, SURE?, BASS VOICE · <NAME>, GRIT (CLEAN · DIRTY), FILTER (DARK · BRIGHT), TAIL (SHORT · LONG), GLIDE (QUICK · SLOW), HEAR, RESET, LONG NOTES, ONCE, LOOP, TUNE, HOME NOTE, NOTE, LOWER, HIGHER, FINE, −, +, `808 SUB IS ALWAYS IN TUNE.`, `PRESS TUNE. MOVE IT UNTIL THE TWO SOUNDS ARE THE SAME NOTE.`, `THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB`.
- DESIGN.md is binding: radius 0/2px, bevels not blurred shadows, DSEG7 for fader readouts, Michroma / IBM Plex Mono, stepped motion. Every new control: a help entry in `src/ui/help/content.ts` + matching `data-help`.
- StrictMode: TUNE start/stop and decoding must be safe to run twice.
- Before "done": `npm run lint`, `npm test`, `npm run build` all pass.
- Commits: Conventional Commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Branch `v0.9-bass-library` (exists). Do not merge; open a PR to `main` with `Closes #31`.

## Review Focus

1. **Upgrading a real v1 database** (projects + break audio, no `bassSounds`) must keep everything → Task 3 test `keeps v1 projects and audio when upgrading to v2`.
2. **Deleting a project whose break bytes equal a library sample's bytes** must keep the sample's audio → Task 3 test `project delete keeps audio the library uses`.
3. **A song opened before the library has been read** must not show "gone" or rewrite the song → Task 9 test `song with a sample id is not treated as missing before the library is ready`.
4. **Undo / redo of a fader move on a sample** updates that sample's `last` too → Task 9 test `undo writes the restored values to last`.
5. **A .jungle with damaged `bassSample` data** still opens (falls back to missing-sample) → Task 8 test `damaged bassSample still opens the song`.

---

### Task 1: Song model — sound by id, new faders, v0.8 migration

**Files:**
- Modify: `src/model/bass.ts`, `src/model/bassPresets.ts`, `src/model/sanitize.ts`, `src/state/songReducer.ts`, `src/audio/bassVoice.ts` (GLIDE range only), `src/ui/panel/BassSection.tsx` (only enough to compile: one 808 SUB key dispatching the new action)
- Test: `src/model/bass.test.ts`, `src/model/bassPresets.test.ts`, `src/model/sanitize.test.ts`, `src/state/state.test.ts`, `src/audio/bassVoice.test.ts`

**Interfaces:**
- Produces (in `src/model/bass.ts`):
  ```ts
  export const SUB_808 = '808-sub'
  export interface BassValues { grit: number; filter: number; tail: number; glide: number; loop: boolean }
  export interface BassSound extends BassValues { id: string }
  export const SUB_808_START: BassValues   // { grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false }
  export const SAMPLE_START: BassValues    // { grit: 0.12, filter: 0.9, tail: 0.66, glide: 0.74, loop: false }
  export const isSampleId: (id: string) => boolean   // /^[0-9a-f]{64}$/
  /** what the voice plays: the sound itself, or 808 SUB's start settings when its sample isn't available */
  export function voiceSound(sound: BassSound, sampleAvailable: boolean): BassSound
  ```
  `defaultBass().sound = { id: SUB_808, ...SUB_808_START }`. `BassSoundId`, `BASS_SOUNDS`, `BASS_SOUND_IDS` are removed; `LINE_*` stay in `bassPresets.ts`.
- Produces (`SongAction`):
  ```ts
  | { type: 'bassSound'; id: string; values: BassValues }   // sets the song's sound; no-op if same id
  | { type: 'setBassSound'; patch: Partial<BassValues> }    // faders clamped 0..1 (2 decimals), loop boolean
  | { type: 'resetBassSound' }                               // SUB_808_START or SAMPLE_START by id
  ```
- Produces (`bassVoice.ts`): `glideSeconds(v) = 0.02 + 0.38 * clamp(v)`; `filterHz(v) = 80 * 100 ** clamp(v)`.

- [ ] **Step 1: Write the failing tests**
  - `sanitize.test.ts` `loads a v0.8 song's bass sound`: input `bass.sound = { preset: '808-sub', grit: 0.31, tail: 0.41, glide: 0.43 }` → `{ id: '808-sub', grit: 0.31, filter: 1, tail: 0.41, glide: 0.26, loop: false }`; and `glideSeconds(0.26)` is within 0.01 s of v0.8's `0.02 + 0.23 * 0.43`.
  - `sanitize.test.ts` `keeps a sample id and drops a bad one`: `id: 'a'.repeat(64)` kept; `id: 'xyz'` → `'808-sub'`; `loop: 'yes'` → `false`; `filter: 7` → `1`.
  - `bass.test.ts` `voiceSound falls back to 808 SUB start when the sample is missing`: `voiceSound({ id: 'a'.repeat(64), ...SAMPLE_START, grit: 0.9 }, false)` → `{ id: '808-sub', ...SUB_808_START }`; with `true` → unchanged; an 808 sound → unchanged either way.
  - `state.test.ts`: `bassSound` sets id + values and is a no-op for the same id; `setBassSound` patches `filter` and `loop`; `resetBassSound` on a sample id gives `SAMPLE_START`, on 808 gives `SUB_808_START`; all are undoable.
  - `bassVoice.test.ts`: `glideSeconds(1) === 0.4`, `filterHz(0) === 80`, `filterHz(1) === 8000`, `filterHz(0.9)` ≈ 5048.
- [ ] **Step 2: Run `npx vitest run src/model src/state src/audio/bassVoice.test.ts` — expect the new tests to FAIL.**
- [ ] **Step 3: Implement the interfaces above.** Sanitize: a raw sound with `preset` and no `id` is v0.8 → id `'808-sub'`, `glide = round2(0.23 * old / 0.38)`, `filter 1`, `loop false`. Update `BassSection.tsx` minimally (one `808 SUB` key: `dispatch({ type: 'bassSound', id: SUB_808, values: SUB_808_START })`; RESET → `resetBassSound`) so the build passes; Task 10 replaces it.
- [ ] **Step 4: Run `npm test` and `npm run build` — PASS** (fix existing tests that used `preset`).
- [ ] **Step 5: Commit** `feat(model): a bass sound is an id with GRIT, FILTER, TAIL, GLIDE and ONCE/LOOP; v0.8 songs keep their sound`

---

### Task 2: Library record model

**Files:**
- Create: `src/model/bassLibrary.ts`, `src/model/bassLibrary.test.ts`
- Modify: `src/model/sanitize.ts` (+ `sanitizeBassRecord`), `src/model/sanitize.test.ts`

**Interfaces:**
- Consumes: `BassValues`, `SAMPLE_START`, `isSampleId` (Task 1).
- Produces:
  ```ts
  export interface BassRecord { id: string; name: string; home: number; fine: number; last: BassValues; addedAt: number }
  export const HOME_MIN = 21, HOME_MAX = 60, FINE_STEP = 10, FINE_MAX = 50, NAME_MAX = 24
  export function bassNameFromFile(fileName: string): string
  export function sortRecords(list: BassRecord[]): BassRecord[]       // A–Z by name, then id
  export function nudgeHome(r: BassRecord, semitones: number): BassRecord   // clamped HOME_MIN..HOME_MAX
  export function nudgeFine(r: BassRecord, steps: number): BassRecord       // ±FINE_STEP per step, clamped ±FINE_MAX
  export function noteName(midi: number): string                      // 33 → 'A1', 44 → 'G#2'
  // sanitize.ts
  export function sanitizeBassRecord(raw: unknown): BassRecord | null
  ```
- [ ] **Step 1: Write the failing tests**: `bassNameFromFile('Dred Bass - 4A.wav') === 'DRED BASS'`, `('Gang Sub.wav') === 'GANG SUB'`, `('x - 10B.aiff') === 'X'`, a 40-char name is cut to 24; `noteName(30) === 'F#1'`; `nudgeHome` stops at 21 and 60; `nudgeFine` stops at ±50; `sanitizeBassRecord` drops a record with a bad id or no name, clamps `home` to 21..60 (rounded), `fine` to ±50 (multiple of 10), fills `last` from `SAMPLE_START`.
- [ ] **Step 2: Run `npx vitest run src/model` — FAIL.**
- [ ] **Step 3: Implement.** Key tag rule: strip extension, then a trailing `/\s*-\s*\d{1,2}[AB]$/i`, trim, upper-case, cut to 24.
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(model): bass library records, names from files, home note and fine nudges`

---

### Task 3: Storage — database v2 and the library store

**Files:**
- Modify: `src/storage/idb.ts`, `src/storage/store.ts`
- Test: `src/storage/store.test.ts`

**Interfaces:**
- Consumes: `BassRecord`, `sanitizeBassRecord` (Task 2).
- Produces (on `ProjectStore`, both backends):
  ```ts
  listBassSounds(): Promise<BassRecord[]>           // sanitized, sorted with sortRecords
  putBassSound(r: BassRecord): Promise<void>
  removeBassSound(id: string): Promise<void>        // deletes record + its audio unless a project's break uses that id
  export function unusedAudio(audioIds: string[], projects: StoredProject[], libraryIds: string[]): string[]
  ```
  `DB_VERSION = 2`; `onupgradeneeded` creates `projects` (keyPath `id`), `audio`, `meta`, `bassSounds` (keyPath `id`) each only if `!db.objectStoreNames.contains(name)`.
- [ ] **Step 1: Write the failing tests** (run for both backends where it applies):
  - `keeps v1 projects and audio when upgrading to v2`: with a fresh `IDBFactory`, open `junglist-machine` at version 1 creating the three v1 stores, put a project and an audio entry, close; then `idbStore()` → `list()` has the project, `getAudio` returns the bytes, `listBassSounds()` is `[]`.
  - `library round trip`: put two records → listed A–Z; remove one → gone, its audio gone.
  - `project delete keeps audio the library uses`: a project whose `break.id` equals a library record id; `remove(project)` → `getAudio(id)` still returns bytes.
  - `removeBassSound keeps audio a project break uses`.
- [ ] **Step 2: Run `npx vitest run src/storage` — FAIL.**
- [ ] **Step 3: Implement.** `remove(id)` reads library keys in the same transaction (`['projects','audio','bassSounds']`).
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(storage): database v2 keeps old projects and adds the bass library`

---

### Task 4: Starting pitch guess

**Files:**
- Create: `src/audio/analysis/pitch.ts`, `src/audio/analysis/pitch.test.ts`

**Interfaces:**
- Produces: `export function guessHome(samples: Float32Array, sampleRate: number): number` — MIDI note, integer; `33` when unsure.
- [ ] **Step 1: Write the failing tests** with generated signals (add a `saw(freq, seconds, rate)` helper to `testSignals.ts` if missing): sine 55 Hz → 33; sine 46.25 Hz → 30; saw 73.42 Hz → 38; sine 61.74 Hz with a 0.1 s noise burst at the start → 35; silence → 33; white noise → 33.
- [ ] **Step 2: Run `npx vitest run src/audio/analysis` — FAIL.**
- [ ] **Step 3: Implement**: skip the first 10% of the signal, take up to 0.5 s; normalized autocorrelation over lags for 25–200 Hz; take the first lag whose value is ≥ 0.9 × the best (avoids octave-down picks); if the best is < 0.5, return 33; `round(69 + 12·log2(f/440))`.
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(audio): guess a bass sample's home note when it is loaded`

---

### Task 5: Loop region with a smooth seam

**Files:**
- Create: `src/audio/loopSeam.ts`, `src/audio/loopSeam.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const SEAM_SECONDS = 0.02
  export function loopRegion(durationSec: number): { start: number; end: number }   // start = 0.45·d, end = start + min(0.5, 0.5·d), both clamped to d
  export function seamChannels(channels: Float32Array[], sampleRate: number, region: { start: number; end: number }): Float32Array[]  // new arrays, inputs untouched
  ```
- [ ] **Step 1: Write the failing tests**: `loopRegion(2)` → `{ start: 0.9, end: 1.4 }`; `loopRegion(0.8)` → `{ start: 0.36, end: 0.76 }`; for a 1 kHz sine whose loop length isn't a whole number of cycles, the jump from the sample before `end` to the sample at `start` in the seamed copy is < 0.05 (in the original it is larger); samples outside the last 20 ms before `end` are unchanged; the input arrays are not modified.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement**: over the last `n = SEAM_SECONDS·rate` samples before `end`, `out[end−n+i] = a·(1−t) + b·t` with `a` the original sample there, `b = in[start−n+i]`, `t = i/n` (equal-power optional). If `start < n`, shorten `n` to `start`.
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(audio): the middle of a bass sample can loop without a click`

---

### Task 6: The sampler voice

**Files:**
- Modify: `src/audio/bassVoice.ts`
- Test: `src/audio/bassVoice.test.ts` (extend the existing fake context with `createBufferSource`, `createBiquadFilter`, `createBuffer`)

**Interfaces:**
- Consumes: `BassSound` (Task 1), `filterHz`, `glideSeconds`, `loopRegion`, `seamChannels` (Task 5), `BassEvent` (`planner.ts`, unchanged).
- Produces:
  ```ts
  export interface BassSample { id: string; buffer: AudioBuffer; home: number; fine: number }
  export function sampleRate(midi: number, s: Pick<BassSample, 'home' | 'fine'>): number   // 2 ** ((midi - home - fine/100) / 12)
  export function createBassVoice(ctx: BaseAudioContext, out: AudioNode, sound: BassSound, gain: number, sample?: BassSample | null): BassVoice
  // BassVoice.update gains the sample: update(sound, gain, at, sample?: BassSample | null)
  ```
  With no sample (or `sound.id === '808-sub'`) the v0.8 808 chain is built unchanged. With a sample: per-note `AudioBufferSourceNode` → note gain → `BiquadFilter` (lowpass, Q 0.7, `filterHz(filter)`) → drive → saturation curve → make-up → level → out. The seamed loop buffer is made once per voice (only needed when `loop` is on; make it lazily).
- [ ] **Step 1: Write the failing tests** (each asserts on fake nodes / param calls):
  - `sample note plays at the right rate`: home 33, fine 0, midi 45 → source `playbackRate` 2; home 30, fine −20, midi 33 → `2 ** ((33 − 30 + 0.2)/12)`.
  - `a new note cuts the last`: two non-slide notes → first source's gain ramps to 0 within 3 ms of the second's start and the first source is stopped; a second source starts.
  - `slide bends the sounding source`: a slide event while the last note sounds creates no new source; its `playbackRate` gets an `exp` ramp to the new rate ending at `start + glideSeconds(glide)`.
  - `slide after a ONCE sample ran out starts fresh`: a 0.5 s buffer at rate 1, previous note started at 0 with a 2 s length, slide at 1.0 s → a new source.
  - `LOOP loops the seamed middle`: `loop: true` → source `loop === true`, `loopStart`/`loopEnd` from `loopRegion(buffer.duration)`, its buffer is not the original.
  - `ONCE plays once`: `loop: false` → `loop === false`, original buffer.
  - `filter follows FILTER`: filter frequency set to `filterHz(0.9)`; `update` with `filter: 0.5` → `setTargetAtTime(filterHz(0.5), at, 0.01)`.
  - `update retunes a held note`: `update(..., sample with home 32)` while a note at midi 33 sounds → `playbackRate` target `2 ** (1/12)`.
  - `808 SUB chain is unchanged`: the existing 808 tests still pass untouched.
- [ ] **Step 2: Run `npx vitest run src/audio/bassVoice.test.ts` — FAIL.**
- [ ] **Step 3: Implement.** Track per note `{ src, gain, rate, startedAt, posAtStart, relStart, relEnd }`; for ONCE "still sounding" = `start <= relEnd` and `posAtStart + (start − startedAt)·rate < buffer.duration` (bends approximated linearly). Gain envelope as v0.8 (ATTACK 0.005, DIP 0.003, TAIL release); When a slide extends a note, call `src.stop(newRelEnd + 0.01)` again (the Web Audio spec applies the latest `stop()` call), as the lab did.
- [ ] **Step 4: Run `npm test` — PASS.**
- [ ] **Step 5: Commit** `feat(audio): bass samples play from the note screen, pitched by speed, with slides that bend`

---

### Task 7: Engine and export use the sample; TUNE

**Files:**
- Modify: `src/audio/engine.ts`, `src/audio/render.ts`
- Test: `src/audio/engine.test.ts`, `src/audio/render.test.ts`

**Interfaces:**
- Consumes: `BassSample`, `createBassVoice` (Task 6), `voiceSound` (Task 1).
- Produces on `AudioEngine`:
  ```ts
  /** the decoded sample for the song's current bass sound, or null (808 SUB, or not available yet) */
  setBassSample(sample: BassSample | null): void
  /** starts (true) or stops (false) TUNE for the current sample: hums on A1 (gain 0.25) and A2 (gain 0.08) + the sample looped at the rate for MIDI 33 */
  tune(on: boolean): Promise<void>
  ```
  `renderWav(song, buffer, opts & { bassSample?: BassSample | null })`.
  Voice rebuild rule: rebuild (retire old, as `retireBass`) when the sample id changes or 808 ↔ sample; otherwise `update(...)` (covers faders, lane level, home/fine). The voice is built from `voiceSound(song.bass.sound, !!sample)`.
- [ ] **Step 1: Write the failing tests**:
  - `engine.test.ts` `setBassSample with a new id rebuilds the voice; same id with a new home updates it` (use the module's existing test seams / mocks).
  - `engine.test.ts` `tune(true) twice leaves one set of hums` (StrictMode safety); `play()` while tuning stops TUNE.
  - `render.test.ts` `renders a sample bass song with the sample voice`: a song with a sample id and `bassSample` (buffer from `fakeAudio.ts`) → the offline context created a buffer source with the bass sample's buffer; without `bassSample` the 808 oscillator is used.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.** TUNE nodes go through the current voice's filter/drive chain values (build a small chain with the song's FILTER and GRIT); the sample source loops `loopRegion` on the seamed buffer. `setBassSample` while tuning retunes the TUNE source (10 ms `setTargetAtTime`).
- [ ] **Step 4: Run `npm test` — PASS.**
- [ ] **Step 5: Commit** `feat(audio): live playback, export and TUNE play the song's bass sample`

---

### Task 8: Project files carry the bass sample

**Files:**
- Modify: `src/storage/projectFile.ts`
- Test: `src/storage/projectFile.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface FileBassSample { name: string; home: number; fine: number; bytes: ArrayBuffer; type: string }
  encodeProject(song, audio, bassSample?: FileBassSample | null): string     // adds bassSample: { name, home, fine, type, base64 } when given
  decodeProject(text): Promise<{ song; audio; bassSample: (FileBassSample & { id: string }) | null }>
  ```
  On decode, the id is `audioId(bytes)` and is written into `song.bass.sound.id`; name/home/fine go through `sanitizeBassRecord` rules.
- [ ] **Step 1: Write the failing tests**: round trip keeps bytes, name, home, fine, and the song's id equals `audioId(bytes)`; `old file without bassSample opens` (bassSample null, song unchanged); `damaged bassSample still opens the song` (bad base64 → bassSample null, song still returned with its id).
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(storage): a .jungle file carries the bass sample its song uses`

---

### Task 9: `useBassLibrary` — load, decode, tune, remove, remember

**Files:**
- Create: `src/state/useBassLibrary.ts`, `src/state/useBassLibrary.test.tsx`

**Interfaces:**
- Consumes: `ProjectStore` library methods (Task 3), `BassRecord` helpers (Task 2), `guessHome` (Task 4), `AudioEngine.decode`, `audioId`, `mono` from `src/audio/load.ts`.
- Produces:
  ```ts
  export interface BassLibrary {
    ready: boolean                       // library read from storage
    records: BassRecord[]                // sorted
    load(files: File[]): Promise<{ added: string | null; skipped: number }>   // added = last new id
    remove(id: string): Promise<void>
    tune(id: string, change: { semitones?: number; fineSteps?: number }): void  // saves at once
    remember(id: string, values: BassValues): void                             // writes last
    sample(id: string): BassSample | null                                      // decoded, else null (starts decoding)
    importSample(s: FileBassSample & { id: string }, values: BassValues): Promise<void>  // adds if absent, keeps existing tuning
  }
  export function useBassLibrary(store: ProjectStore | null, decode: (b: ArrayBuffer) => Promise<AudioBuffer>): BassLibrary
  export function missingSample(sound: BassSound, lib: Pick<BassLibrary, 'ready' | 'records'>): boolean   // ready && isSampleId && not in records
  ```
  `load`: per file → skip if `> 20 s`, undecodable, or id already in records; else record `{ id, name: bassNameFromFile, home: guessHome(mono, rate), fine: 0, last: SAMPLE_START, addedAt: Date.now() }` + `putAudio(id, bytes, file.type || 'audio/wav')` + `putBassSound`.
- [ ] **Step 1: Write the failing tests** (memoryStore, fake decode from `fakeAudio.ts`):
  - `load adds files, guesses home and skips duplicates and long files` (a 55 Hz 1 s fake → home 33; same bytes twice → one record; a 25 s fake → skipped: 1).
  - `remove drops the record and the audio`.
  - `tune moves home and fine and saves`.
  - `song with a sample id is not treated as missing before the library is ready` (`missingSample` false while `ready` false; true once ready and absent).
  - `importSample keeps an existing record's tuning`.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** `feat(state): the bass library hook loads, tunes and removes samples`

---

### Task 10: The BASS screen — SOUND list, BASS VOICE, TUNE, KEY moved; App wiring; help

**Files:**
- Create: `src/ui/panel/SoundList.tsx`, `src/ui/panel/TunePanel.tsx`, `src/ui/panel/soundlist.test.tsx`
- Modify: `src/ui/panel/BassSection.tsx`, `src/ui/panel/TransportRow.tsx` (KEY readout slot on BASS), `src/ui/panel/panel.css`, `src/App.tsx`, `src/ui/help/content.ts`, `src/ui/panel/basssection.test.tsx`, `src/App.*.test.tsx` as needed
- Test: also `src/ui/help/coverage.test.tsx` (must pass), a new `src/App.basslibrary.test.tsx`

**Interfaces:**
- Consumes: everything above. App owns: `const lib = useBassLibrary(store, engine.decode)`; effect `engine.setBassSample(isSampleId(id) ? lib.sample(id) : null)`; effect on `song.bass.sound` change → `lib.remember(id, values)` when the id is in `lib.records` (covers undo/redo); picking → `dispatch({ type: 'bassSound', id, values: record?.last ?? SUB_808_START })`; a fader/RESET/ONCE-LOOP edit while `missingSample` → first `bassSound(SUB_808, SUB_808_START)` then the edit; LOAD → `lib.load(files)` then pick `added`; `.jungle` import → `lib.importSample(...)`; `.jungle` export → pass the record + audio as `FileBassSample`; render passes `bassSample`.
- Produces:
  ```ts
  SoundList({ records, current: string /* id the song shows: SUB_808 when missing */, notice: string | null, onPick(id), onLoad(files: File[]), onRemove(id) })
  TunePanel({ record: BassRecord | null /* null = 808 SUB */, tuning: boolean, onTune(), onNote(semitones: 1 | -1), onFine(steps: 1 | -1) })
  ```
  Layout and look exactly as mockup option A: top row `392px 1fr 300px`; list screen ~8 lines, scroll keeps the lit line in view; UP / DOWN / LOAD / REMOVE (REMOVE dark, two-press `SURE?` like PROJECTS DELETE, disabled on 808 SUB); BASS VOICE strip `BASS VOICE · <NAME>`, four faders + HEAR, RESET, LONG NOTES ONCE / LOOP; FILTER and ONCE / LOOP disabled (dark) on 808 SUB; TUNE screen + keys, all dark on 808 SUB with `808 SUB IS ALWAYS IN TUNE.`. LOAD uses a hidden `<input type="file" multiple accept="audio/*">`. TUNE stops on START, on picking another sound, and on leaving the BASS screen.
  Help entries (ids, plain words, `data-help` on each control): `bass-sound`, `bass-updown`, `bass-load`, `bass-remove`, `bass-filter`, `bass-longnotes`, `bass-tune`, `bass-note`, `bass-fine`; update `bass-grit`, `bass-tail`, `bass-glide`, `bass-hear`, `bass-reset`, `bass-key`; HOW TO step 4 mentions loading your own bass sounds.
- [ ] **Step 1: Write the failing tests**:
  - `soundlist.test.tsx`: 808 SUB first then A–Z; clicking a line calls `onPick(id)`; UP/DOWN pick neighbours and stop at the ends; REMOVE needs two presses and is disabled on 808 SUB; the notice line renders.
  - `basssection.test.tsx`: FILTER and ONCE/LOOP disabled on 808 SUB; ONCE/LOOP dispatch `setBassSound({ loop })`; RESET dispatches `resetBassSound`; strip shows the sound name.
  - `App.basslibrary.test.tsx` (engine mocked, memoryStore): LOAD two fake files → list has 3 lines and the last loaded is lit; moving a fader on a sample then picking 808 and back restores the moved value (from `last`); `undo writes the restored values to last`; a song whose sample is missing shows 808 SUB lit and the notice; TUNE calls `engine.tune(true)` and START calls `engine.tune(false)`.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm run lint && npm test && npm run build` — PASS.**
- [ ] **Step 5: Screenshot check**: run the app (`npm run dev`), open BASS, compare against mockup option A (`.superpowers/brainstorm/88943-1798130501/content/sound-library.html`) and say what matches and what doesn't; fix differences. Load a few of the owner's samples locally to try it (never commit them).
- [ ] **Step 6: Commit** `feat(ui): the BASS screen gets a sound list with LOAD, TUNE and per-sound faders`

---

### Task 11: Ship v0.9.0

**Files:**
- Modify: `package.json` (version `0.9.0`), `CHANGELOG.md` (dated entry written for the owner: load your own bass sounds, tune them once, FILTER and ONCE/LOOP, project files carry the sample), `README.md` (status line)

- [ ] **Step 1: Update the three files.**
- [ ] **Step 2: Run `npm run lint && npm test && npm run build` — all PASS.**
- [ ] **Step 3: Commit** `chore: v0.9.0`
- [ ] **Step 4: Push and open a PR to `main`** with a summary, a listen-test checklist for the owner (load the Blu Mar Ten folder, retune Tronik / Wheel Up / Who Run, try ONCE and LOOP, slide, export a WAV, reopen an old v0.8 song), `Closes #31`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Do not merge.
- [ ] **Step 5: Notify the owner**: `terminal-notifier -title "Claude Code" -message "v0.9 bass library PR is ready for your listen test"`.
