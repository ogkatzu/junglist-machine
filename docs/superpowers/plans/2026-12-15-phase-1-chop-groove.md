# Phase 1: Chop & Groove Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load a break (the Amen first), chop it, build a groove on a step grid with per-step tweaks, Vary, three patterns and undo, and hear it play in time, all inside the approved drum-machine panel.

**Architecture:** The song stays a plain JSON model (`src/model`) holding break info, slices and patterns. The decoded `AudioBuffer` lives outside the model, held by the App and handed to the engine. Pure functions do all the music and DSP decisions (chopping, onset detection, slice classification, hit planning, Vary, undo history), and every one of them is unit-tested. The Tone.js engine (`src/audio/engine.ts`) only executes planned hits on the audio clock. React components in `src/ui/panel/` draw the v3 panel and edit the model through one reducer with history.

**Tech Stack:** React 19, TypeScript, Vite, Vitest + Testing Library, Tone.js 15 (`Tone.ToneBufferSource`, `Tone.ToneAudioBuffer`, `Tone.getDraw()`, `Tone.getContext().decodeAudioData`), fonts via `@fontsource/michroma`, `@fontsource/ibm-plex-mono` and `dseg` (all OFL-1.1, self-hosted).

**Spec:** `docs/superpowers/specs/2026-12-14-jungelist-machine-design.md` (sections 5.2–5.4, 5.11). **Visual authority:** `design/DESIGN.md` and the approved mockup `design/mockups/v3/chop-groove.html` (generator: `design/mockups/gen_chop_groove_v3.py`, which holds the exact CSS).

## Global Constraints

- App name **Junglist Machine** everywhere (title, nameplate, `package.json` name `junglist-machine`).
- Defaults: tempo **170 BPM** (range 150–185), swing **10%** (range 0–30%), 16 steps per bar, patterns of **1, 2 or 4 bars**.
- Chop options: **8, 16 or 32** equal slices, or **by hits** (transient detection). Slice markers can be dragged.
- Pitching a slice changes its speed too. There is no time-stretching: slices are retriggered on the grid.
- Choke is on for breaks: a new hit cuts the previous one.
- A new break's default pattern is the original break playing in order.
- Patterns are named **A, B, C** (my call from the approved mockup; the spec's own example names "Main / Fill / Sparse" can come later as labels).
- Undo/redo for all edits: **Cmd+Z / Cmd+Shift+Z** (Ctrl on non-Mac). **Space** always plays/stops.
- All sound is scheduled on the audio clock, never from UI timers.
- Nothing copyrighted is bundled. The break is always user-supplied. `design/refs/` never ships.
- UI copy is plain words, no jargon. Words use Michroma (white labels, sandstone silkscreen titles). Numbers on displays use DSEG7 Classic Bold Italic. Other numbers use IBM Plex Mono. No dark text on panels; dark text only appears on light key caps.
- Palette, depth and component rules come verbatim from `design/DESIGN.md` → "Interface". Port the CSS from the v3 generator rather than inventing new values.
- Desktop Chrome. The panel is designed at 1440×900 and must not overflow at 1280×800. It scales down with CSS `zoom` below that (no responsive reflow this phase).

## Review Focus

1. **Loading a file that isn't audio, is corrupt, or is over 50 MB** → a plain-words error appears in the display window and the previous break (if any) stays loaded. Test in Task 7.
2. **A very short (<0.3 s) or very long (>60 s) file, or a file with no clear hits, chopped "by hits"** → it still loads. The bar guess stays within 1–8. "By hits" falls back to 16 equal slices when fewer than 4 onsets are found. Tests in Tasks 2 and 3.
3. **Changing the slice count (8/16/32/hits) or the break's bar length after building a groove** → steps never point at a missing slice: indices are remapped proportionally. Test in Task 2.
4. **Changing pattern, bar count or tempo while playing** → exactly one step schedule stays active, and the playhead wraps correctly when the pattern shrinks below the current step. Test in Task 6.
5. **Ejecting the break while playing** → playback carries on silently (no crash, no stale hits), and the steps show as empty-state. Test in Task 6.

---

## File Structure

```
index.html, package.json                       rename (Task 1)
src/main.tsx                                   font imports (Task 1)
src/ui/panel/panel.css                         design tokens + chassis/key/led/strip/plate CSS ported from v3 (Task 1)
src/ui/panel/Key.tsx, Led.tsx, Chassis.tsx     primitives (Task 1)
src/model/song.ts                              Song gains break/slices/patterns (Task 2)
src/model/breakInfo.ts                         tempo/bars math, equal chop, marker move, remap (Task 2)
src/model/pattern.ts                           Step/Pattern types + ops (Task 2)
src/audio/analysis/onsets.ts                   detectOnsets (Task 3)
src/audio/analysis/classify.ts                 classifySlice → 'k'|'s'|'h'|'g'|'c' (Task 3)
src/audio/analysis/peaks.ts                    peaks for drawing (Task 3)
src/state/history.ts                           pure undo history (Task 4)
src/state/songReducer.ts, useSong.ts           actions + hook (Task 4)
src/model/vary.ts                              Vary generator + seeded rng (Task 5)
src/audio/hits.ts                              planHit, stepDuration, swingOffset (Task 6)
src/audio/engine.ts                            sequencer replaces metronome when a break is loaded (Task 6)
src/audio/load.ts                              decodeBreakFile (Task 7)
src/ui/panel/Header.tsx, Cartridge.tsx, EmptyWindow.tsx   (Task 7)
src/ui/panel/Waveform.tsx, waveGeometry.ts     (Task 8)
src/ui/panel/Fader.tsx, SlicePanel.tsx         (Task 9)
src/ui/panel/TransportRow.tsx, StepSection.tsx, useKeyboard.ts   (Task 10)
src/App.tsx                                    wiring (Tasks 7–10)
src/ui/TransportBar.tsx (+test)                deleted in Task 10 (its Space logic moves to useKeyboard)
public/img/amen-art.png, public/img/empty-break.png   copied from assets/img (Task 7)
```

---

### Task 1: Rename, fonts, panel primitives

**Files:**
- Modify: `index.html` (`<title>Junglist Machine</title>`), `package.json` (`"name": "junglist-machine"`), `src/main.tsx` (import fonts + `panel.css`; remove `index.css` import and delete `src/index.css`), `src/App.tsx` + `src/App.test.tsx` (heading text `Junglist Machine`)
- Create: `src/ui/panel/panel.css`, `src/ui/panel/Key.tsx`, `src/ui/panel/Led.tsx`, `src/ui/panel/Chassis.tsx`, `src/ui/panel/primitives.test.tsx`
- Also commit the approved design material: `PRODUCT.md`, `design/DESIGN.md`, `design/scenes/`, `design/mockups/`, `assets/img/`. Add `design/refs/` and `design/renders/` to `.gitignore`.

**Interfaces:**
- Produces:
  ```ts
  type KeyVariant = 'sand' | 'dark' | 'go' | 'sel'
  function Key(props: { label?: string; under?: string; lamp?: boolean; variant?: KeyVariant; big?: boolean;
    pressed?: boolean; disabled?: boolean; ariaLabel?: string; onPress?(): void; className?: string }): JSX.Element
  // <button aria-pressed={pressed}>; the lamp is a <i class="lamp lit?"> rendered only when lamp !== undefined
  function Led(props: { text: string; size?: number }): JSX.Element   // aria-label = text, ghost of '8's behind lit digits
  function Chassis(props: { children: ReactNode }): JSX.Element      // gradient panel + 4 corner screws
  ```
- CSS classes match the v3 generator: `.chassis .plate .recess .strip .sect .key .cap .lamp .led .wm .screw`. Custom properties are the `:root` block of `gen_chop_groove_v3.py`.

- [ ] **Step 1:** `npm i @fontsource/michroma @fontsource/ibm-plex-mono dseg`. In `panel.css`, declare `@font-face DSEG7` from `dseg/fonts/DSEG7-Classic/DSEG7Classic-BoldItalic.woff2`.
- [ ] **Step 2: Failing tests** in `primitives.test.tsx`:
  - `Key` with `lamp={true}` renders an element with class `lamp lit`; with `lamp={false}` it renders `lamp` without `lit`; with no `lamp` prop it renders no lamp.
  - `Key` with `pressed` → `aria-pressed="true"`. Clicking calls `onPress` once. `disabled` → the button is disabled and `onPress` is not called.
  - `Led text="170.0"` → `getByLabelText('170.0')`, and the ghost text is `888.8`.
  - `Chassis` renders its children and 4 `.screw` elements.
- [ ] **Step 3:** `npx vitest run src/ui/panel` → FAIL (modules missing).
- [ ] **Step 4:** Implement the primitives and port the CSS.
- [ ] **Step 5:** `npm test` passes (update `App.test.tsx` and `App.strict.test.tsx` heading expectations to `Junglist Machine`). `npm run build` passes.
- [ ] **Step 6:** Commit: `feat(ui): junglist rename, fonts, panel primitives` (plus a separate commit `docs: design brief, scenes, approved mockups` for the design material).

---

### Task 2: Break, slice and pattern model

**Files:**
- Create: `src/model/breakInfo.ts`, `src/model/pattern.ts`, `src/model/breakInfo.test.ts`, `src/model/pattern.test.ts`
- Modify: `src/model/song.ts`, `src/model/song.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // breakInfo.ts
  export type ChopMode = 8 | 16 | 32 | 'hits'
  export type SliceKind = 'k' | 's' | 'h' | 'g' | 'c'   // kick snare hat ghost crash
  export interface Slice { start: number; end: number; kind: SliceKind }   // seconds into the break
  export interface BreakInfo { name: string; durationSec: number; bars: number; originalTempo: number }
  export function originalTempo(durationSec: number, bars: number): number      // bars*4*60/duration, 1 decimal
  export function guessBars(durationSec: number): 1 | 2 | 4 | 8                   // bars whose tempo is nearest 140, tempo within 70–200; else 4
  export function chopEqual(durationSec: number, n: number): Array<{ start: number; end: number }>
  export function slicesFromOnsets(onsets: number[], durationSec: number): Array<{ start: number; end: number }>
     // fewer than 4 onsets → chopEqual(duration, 16); first slice always starts at 0; max 32 slices (keep the strongest-spaced first 32 in time order)
  export function moveMarker<T extends { start: number; end: number }>(slices: T[], boundary: number, timeSec: number, minLenSec?: number): T[]
     // boundary i = between slices[i-1] and slices[i] (1..n-1); clamps so both neighbours keep >= minLenSec (default 0.01)
  export function remapSliceIndex(index: number, oldCount: number, newCount: number): number   // floor(index*new/old), clamped to newCount-1

  // pattern.ts
  export const STEPS_PER_BAR = 16
  export type PatternId = 'A' | 'B' | 'C'
  export type PatternBars = 1 | 2 | 4
  export interface Step { slice: number | null; pitch: number; volume: number; length: number; reverse: boolean; muted: boolean }
     // pitch semitones -12..12, volume 0..1, length 0.1..1 (fraction of the slice)
  export interface Pattern { bars: PatternBars; steps: Step[] }                  // steps.length === bars*16
  export function emptyStep(): Step                                              // {slice:null,pitch:0,volume:0.9,length:1,reverse:false,muted:false}
  export function emptyPattern(bars?: PatternBars): Pattern                       // default bars 2
  export function originalOrderPattern(bars: PatternBars, sliceStarts: number[], breakDurationSec: number, breakBars: number): Pattern
     // slice k is placed at step round(sliceStarts[k] / breakDuration * breakBars*16); steps beyond bars*16 are dropped;
     // if breakBars < pattern bars, the break repeats to fill the pattern
  export function setPatternBars(p: Pattern, bars: PatternBars): Pattern          // grow by repeating existing bars; shrink by truncating
  export function updateStep(p: Pattern, index: number, patch: Partial<Step>): Pattern   // clamps pitch/volume/length into range
  export function remapPattern(p: Pattern, oldCount: number, newCount: number): Pattern

  // song.ts (additions; version stays 1)
  export interface Song { ...existing; break: BreakInfo | null; chop: ChopMode; slices: Slice[];
    patterns: Record<PatternId, Pattern>; current: PatternId }
  // createSong(): break null, chop 16, slices [], patterns A/B/C = emptyPattern(2), current 'A'
  ```

- [ ] **Step 1: Failing tests:**
  - `originalTempo(7.03, 4) === 136.6` and `guessBars(7.03) === 4`. `guessBars(0.2)` and `guessBars(90)` are both in `[1,2,4,8]`.
  - `chopEqual(8, 16)` has 16 slices, the first starting at 0 and the last ending at 8, contiguous.
  - `slicesFromOnsets([0.5, 1], 8)` → 16 equal slices (fallback). `slicesFromOnsets([0.1,0.9,1.7,2.6,3.4], 4)` → 5 slices with the first `start === 0`. With 40 onsets → 32 slices.
  - `moveMarker(chopEqual(4,4), 1, 0.5)` gives a first slice of `{0,0.5}` and a second starting at 0.5. Moving past a neighbour clamps to `end - 0.01`.
  - `remapSliceIndex(15, 16, 8) === 7` and `remapSliceIndex(3, 8, 32) === 12`.
  - `originalOrderPattern(4, chopEqual(7.03,16).map(s=>s.start), 7.03, 4)` has steps 0,4,8,…,60 holding slices 0..15, and every other step empty. With `bars 2` the steps hold slices 0..7 only.
  - `setPatternBars(p2bars, 4)` repeats bars 1–2 into bars 3–4. `setPatternBars(p2bars, 1)` keeps the first 16 steps.
  - `updateStep(p, 0, {pitch: 40, volume: -1, length: 0})` clamps to `12, 0, 0.1`. The original pattern is unchanged.
  - `remapPattern` with 16→8 maps slice 15 → 7 and leaves empty steps empty.
  - `createSong()` adds `break: null, chop: 16, slices: [], current: 'A'`, and patterns A/B/C each have 32 empty steps. The JSON round-trip still equals the original.
- [ ] **Step 2:** `npx vitest run src/model` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run src/model` → PASS.
- [ ] **Step 5:** Commit: `feat(model): break, slices and patterns`.

---

### Task 3: Audio analysis (onsets, slice kind, peaks)

**Files:**
- Create: `src/audio/analysis/onsets.ts`, `classify.ts`, `peaks.ts`, `analysis.test.ts`, `src/audio/analysis/testSignals.ts` (test helpers: `sineBurst`, `noiseBurst`, `silence`, `concat`)

**Interfaces:**
- Produces:
  ```ts
  export function detectOnsets(samples: Float32Array, sampleRate: number, opts?: { minGapSec?: number }): number[]   // seconds, ascending
  export function classifySlice(samples: Float32Array, sampleRate: number, peakOfBreak: number): SliceKind
  export function peaks(samples: Float32Array, buckets: number): { min: Float32Array; max: Float32Array }
  ```
- Onset algorithm (not determined by the tests, so it's fixed here): frame 1024 / hop 512. Energy per frame `E[i]`. Novelty `d[i] = max(0, E[i] − E[i−1])`. Threshold = mean(d) + 1.5·stddev(d). Keep each local maximum over the threshold whose time is ≥ `minGapSec` (default 0.07) after the previous onset. Report the frame start time.
- Classifier heuristic (best guess, labelled as such in the UI legend tooltip). Over the first 80 ms of the slice, compute RMS `r` and zero-crossing rate `z` (crossings per second):
  - `r < 0.25·peakOfBreak` → `'g'` (ghost)
  - `z < 1500` → `'k'`
  - `z > 6000`: `'c'` if the slice is longer than 0.4 s at above 30% of its own peak, else `'h'`
  - otherwise `'s'`

- [ ] **Step 1: Failing tests** (44.1 kHz synthetic signals from `testSignals.ts`):
  - Four noise bursts at 0, 0.5, 1.0 and 1.5 s → `detectOnsets` returns 4 values, each within ±0.025 s of the truth.
  - Silence → `[]`. Two bursts 0.03 s apart → 1 onset.
  - `classifySlice(sineBurst(60 Hz, 0.15 s, amp 0.9), sr, 0.9) === 'k'`. White noise 0.05 s at amp 0.9 → `'h'`. Noise band-passed (simple 1-pole) around 2 kHz at amp 0.8 → `'s'`. The same at amp 0.1 → `'g'`. White noise 0.8 s sustained → `'c'`.
  - `peaks(new Float32Array([0, 1, -1, 0.5]), 2)` → bucket 0 is `{min 0, max 1}`, bucket 1 is `{min −1, max 0.5}`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `npx vitest run src/audio/analysis` → PASS.
- [ ] **Step 5:** Commit: `feat(audio): onset detection, slice kinds, peaks`.

---

### Task 4: Undo history and song reducer

**Files:**
- Create: `src/state/history.ts`, `src/state/songReducer.ts`, `src/state/useSong.ts`, `src/state/state.test.ts`

**Interfaces:**
- Consumes: Task 2 model functions.
- Produces:
  ```ts
  export interface History<T> { past: T[]; present: T; future: T[] }
  export function initHistory<T>(v: T): History<T>
  export function push<T>(h: History<T>, next: T, limit?: number): History<T>   // default limit 100; identical (===) next is a no-op
  export function undo<T>(h: History<T>): History<T>; export function redo<T>(h: History<T>): History<T>

  export type SongAction =
    | { type: 'loadBreak'; info: BreakInfo; slices: Slice[] }          // sets break+slices, chop 16, A = originalOrderPattern(2,…), B,C empty, current A
    | { type: 'ejectBreak' }                                           // break null, slices [] (patterns kept, so re-loading keeps the groove)
    | { type: 'setChop'; chop: ChopMode; slices: Slice[] }             // remaps all patterns old→new count
    | { type: 'setBreakBars'; bars: number }                           // recomputes originalTempo
    | { type: 'moveMarker'; boundary: number; time: number }
    | { type: 'setStep'; index: number; patch: Partial<Step> }
    | { type: 'clearStep'; index: number }
    | { type: 'setPattern'; id: PatternId }
    | { type: 'setBars'; bars: PatternBars }
    | { type: 'vary'; seed: number }
    | { type: 'setTempo'; bpm: number } | { type: 'setSwing'; swing: number }   // swing clamped 0–0.3
    | { type: 'undo' } | { type: 'redo' }
  export function songReducer(h: History<Song>, a: SongAction): History<Song>
  export function useSong(): { song: Song; dispatch(a: SongAction): void; canUndo: boolean; canRedo: boolean }
  ```
  Every action except `undo`/`redo` goes through `push`. Fader drags dispatch once, on release (Task 9).

- [ ] **Step 1: Failing tests:**
  - `push`, `undo` and `redo` round-trip. `push` clears `future`. 101 pushes keep `past.length === 100`. `undo` on an empty past returns the same object.
  - `loadBreak` then `setChop` 16→8 remaps pattern A slices (`15 → 7`).
  - `ejectBreak` → `song.break === null`, and pattern A is still there.
  - `setSwing 0.5` → `0.3`.
  - `undo` after `setStep` restores the previous step.
- [ ] **Step 2–4:** FAIL → implement → `npx vitest run src/state` PASS.
- [ ] **Step 5:** Commit: `feat(state): song reducer with undo/redo`.

---

### Task 5: Vary

**Files:** Create `src/model/vary.ts`, `src/model/vary.test.ts`

**Interfaces:**
- Produces: `export function mulberry32(seed: number): () => number` and `export function vary(p: Pattern, slices: Slice[], rand: () => number): Pattern`
- Rules (fixed here):
  - Never touch step 0 of each bar, or any step whose slice kind is `'k'` on a beat (`index % 4 === 0`).
  - Each other filled step has a 30% chance of one move, chosen with equal weight:
    - (a) **swap**: replace with a random slice of the same kind
    - (b) **stutter**: copy the previous filled step's slice
    - (c) **reverse**: toggle `reverse`
    - (d) **pitch**: set `pitch` to ±2 or ±5
  - The last 4 steps of the pattern get a ghost roll with 40% chance: every step gets the pattern's most-used `'s'` slice at `volume 0.5`, rising +1 pitch per step.
  - If the result equals the input (for example, every roll missed), apply move (c) to the first eligible filled step.

- [ ] **Step 1: Failing tests:**
  - Same seed → identical output. Different seeds (1 vs 2) → outputs differ.
  - Output `steps.length` equals the input's. Step 0 is unchanged. On-beat kick steps are unchanged.
  - Every non-null `slice` is `< slices.length`.
  - A pattern with only step 0 filled → returned unchanged (nothing eligible), with no throw.
  - With ≥2 eligible filled steps, the result `!==` the input in content.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit: `feat(model): vary generator`.

---

### Task 6: Hit planning and the sequencer engine

**Files:**
- Create: `src/audio/hits.ts`, `src/audio/hits.test.ts`
- Modify: `src/audio/engine.ts`, `src/audio/engine.test.ts` (extend the fake `tone` with `ToneBufferSource`, `ToneAudioBuffer`, `getDraw`, `Gain`)

**Interfaces:**
- Consumes: `Song`, `Slice`, `Step`, `STEPS_PER_BAR`.
- Produces:
  ```ts
  // hits.ts
  export interface Hit { offset: number; duration: number; rate: number; reverse: boolean; gain: number }
  export function stepDuration(tempo: number): number                         // 60/tempo/4
  export function swingDelay(stepIndex: number, tempo: number, swing: number): number   // odd steps delayed swing*stepDuration*0.5; even 0
  export function planHit(step: Step, slice: Slice | undefined, breakDurationSec: number, tempo: number, originalTempo: number): Hit | null
     // null when step.slice === null, step.muted, or slice undefined
     // rate = (tempo / originalTempo) * 2 ** (pitch/12)
     // duration = (slice.end - slice.start) * length          (buffer seconds)
     // offset = reverse ? breakDuration - slice.end : slice.start   (reverse plays from the reversed buffer)
     // gain = volume

  // engine.ts: AudioEngine gains
  setBreak(buffer: AudioBuffer | null): void
  setSong(song: Song): void                       // latest song is read at each step (pattern, slices, tempo, swing)
  audition(step: Step, slice: Slice): Promise<void>   // plays one hit now (unlocks audio first)
  onStep(cb: (index: number | null) => void): () => void   // index of the current step via Tone.getDraw().schedule; null on stop; returns unsubscribe
  ```
- Engine behaviour:
  - With a break: `play()` schedules `scheduleRepeat(cb, '16n', 0)` once. The callback keeps `counter`; `index = counter % pattern.steps.length` (recomputed each tick, so a shrink wraps). It plans the hit, stops the previous voice at `time + swingDelay` (choke), and starts `new Tone.ToneBufferSource(reverse ? reversedBuf : buf)` with `playbackRate.value = rate`, `start(time + swingDelay, offset, duration)` (offset and duration in buffer seconds; the source plays them back at `rate`).
  - Without a break: the Phase 0 metronome runs as before.
  - `setBreak` rebuilds the forward and reversed `ToneAudioBuffer` (reverse via `buffer.reverse = true` on a second instance).
  - `stop()` clears the schedule (existing behaviour) and emits `onStep(null)`.

- [ ] **Step 1: Failing tests:**
  - `hits.test.ts`:
    - `stepDuration(170) ≈ 0.08824`.
    - `swingDelay(1, 170, 0.2) ≈ 0.2*0.08824*0.5`, and `swingDelay(2, …) === 0`.
    - `planHit` with pitch 0 at tempo 170 and original 136.6 gives `rate ≈ 1.2445`. Pitch +12 doubles it.
    - With `length 0.5` the duration is half the slice.
    - With reverse, slice `{1,1.5}` in a 7 s break has `offset 5.5`.
    - Muted or empty step → `null`.
  - `engine.test.ts`:
    - With a break and a song, after `play()`, calling the scheduled callback 3 times creates 3 `ToneBufferSource`s, and the 2nd hit stops the 1st (choke). Assert `stop` was called with the 2nd hit's time.
    - Changing the song to a 1-bar pattern while `counter` is 20 → the next index is `20 % 16 = 4`.
    - Pattern / tempo / bars changes while playing never add a schedule (active schedules === 1).
    - `setBreak(null)` while playing → the next callback creates no source and does not throw.
    - `stop()` → `onStep` listener receives `null`.
- [ ] **Step 2–4:** FAIL → implement → `npx vitest run src/audio` PASS (the existing Phase 0 engine tests still pass).
- [ ] **Step 5:** Commit: `feat(audio): break sequencer with choke, swing and pitch`.

---

### Task 7: Loading a break: header, cartridge, empty state

**Files:**
- Create: `src/audio/load.ts`, `src/audio/load.test.ts`, `src/ui/panel/Header.tsx`, `src/ui/panel/Cartridge.tsx`, `src/ui/panel/EmptyWindow.tsx`, `src/ui/panel/loading.test.tsx`
- Copy: `assets/img/amen-art.png` → `public/img/amen-art.png`, `assets/img/empty-break.png` → `public/img/empty-break.png`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces:
  ```ts
  export class BreakLoadError extends Error {}   // message is user-facing copy
  export async function decodeBreakFile(file: File, decode: (buf: ArrayBuffer) => Promise<AudioBuffer>): Promise<AudioBuffer>
     // > 50 MB → BreakLoadError('That file is too big. Try a break under 50 MB.')
     // decode rejects → BreakLoadError("That file isn't audio we can read. Try a WAV, AIFF or MP3.")
  export async function analyseBreak(buffer: AudioBuffer, name: string): Promise<{ info: BreakInfo; slices: Slice[] }>
     // mono mixdown → guessBars → chopEqual(16) → classifySlice per slice
  function Header(props: { projectName: string }): JSX.Element            // chrome nameplate, project name, 7 stage keys (CHOP+GROOVE selected; others disabled, title "Coming in a later phase"), JM-01 badge
  function Cartridge(props: { breakName: string | null; onLoadFile(f: File): void; onEject(): void }): JSX.Element
     // hidden <input type=file accept="audio/*,.wav,.aif,.aiff,.mp3">; LOAD opens it; EJECT disabled when no break; art = /img/amen-art.png when loaded
  function EmptyWindow(props: { error: string | null; onLoadFile(f: File): void }): JSX.Element
     // /img/empty-break.png + "Drop a drum break here to start, or pick a file from your computer." + CHOOSE A FILE; drop target; shows error in LED red
  ```
- App: a whole-panel drag-and-drop also calls `onLoadFile`. On a failure, keep the previous buffer and song, and set `error`. On success, `dispatch({type:'loadBreak', …})` and `engine.setBreak(buffer)`.

- [ ] **Step 1: Failing tests:**
  - `decodeBreakFile` with a 51 MB fake `File` → rejects with `BreakLoadError` and the "too big" message. A decode that rejects → the "isn't audio" message.
  - `analyseBreak` on a synthetic 7.03 s buffer → `info.bars === 4`, `originalTempo === 136.6`, 16 slices.
  - `Cartridge` with `breakName={null}` → EJECT is disabled and the label shows `NO BREAK`. Choosing a file in the input calls `onLoadFile` with it.
  - `EmptyWindow` with `error="x"` shows `x`. Dropping a file (`fireEvent.drop` with `dataTransfer.files`) calls `onLoadFile`.
  - `App`: after a failed load the error text is visible and the cartridge still shows the previous break name.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit: `feat(ui): break cartridge, loading and empty state`.

---

### Task 8: Waveform window

**Files:** Create `src/ui/panel/waveGeometry.ts`, `src/ui/panel/Waveform.tsx`, `src/ui/panel/waveform.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function timeToX(t: number, duration: number, width: number): number
  export function xToTime(x: number, duration: number, width: number): number
  export function sliceAt(t: number, slices: Slice[]): number                     // index, -1 if none
  export function markerNear(x: number, slices: Slice[], duration: number, width: number, tolPx?: number): number   // boundary index or -1, tol 6 px
  function Waveform(props: { buffer: AudioBuffer; slices: Slice[]; selectedSlice: number | null; playheadSec: number | null;
    onPickSlice(i: number): void; onMoveMarker(boundary: number, time: number): void }): JSX.Element
  ```
- Draws on a `<canvas>` (`aria-label="Break waveform, N slices"`): a white trace from `peaks()` on black, dashed slice markers, 2-digit numbers on top, the selected slice in a cobalt fill, the playhead as an LED-red line. Skip drawing when `getContext('2d')` returns null (jsdom).
- Pointer: within the tolerance of a marker, drag moves it (dispatch once on pointerup). Otherwise a click picks the slice under the pointer.
- The read line under the screen: `BREAK <name> · LENGTH ◀ 4 BARS ▶ · ORIGINAL 136.6 BPM · SLICE 03 / 16`. ◀ ▶ are small dark keys that dispatch `setBreakBars` with 1/2/4/8. Below: CHOP INTO keys `8 16 32 HITS` with lamps.

- [ ] **Step 1: Failing tests:**
  - `timeToX(2, 8, 800) === 200` and `xToTime(200, 8, 800) === 2`.
  - `sliceAt(0.3, chopEqual(4,4)) === 0`.
  - `markerNear(101, chopEqual(4,4), 4, 400) === 1` and `markerNear(150, …) === -1`.
  - The component renders a canvas with the label `Break waveform, 16 slices`. Clicking the HITS key calls the chop handler with `'hits'`. Pressing ▶ at 4 bars sets 8.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit: `feat(ui): waveform window with slices and markers`.

---

### Task 9: Slice panel (faders)

**Files:** Create `src/ui/panel/Fader.tsx`, `src/ui/panel/SlicePanel.tsx`, `src/ui/panel/slicepanel.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  function Fader(props: { label: string; value: number; min: number; max: number; step: number; display(v: number): string;
    onChange(v: number): void /* live, while dragging: local only */; onCommit(v: number): void /* once on release/keyup */ }): JSX.Element
     // role="slider", aria-valuenow/min/max, aria-label=label; Arrow Up/Down ±step, PageUp/Down ±5*step, Home/End; LED readout above via <Led>
  function SlicePanel(props: { step: Step | null; stepIndex: number | null; slice: Slice | null; sliceIndex: number | null;
    onPatch(patch: Partial<Step>): void; onHear(): void; onReset(): void }): JSX.Element
  ```
- Title: `STEP 1.3 · SLICE 03 · SNARE` (bar.beat from the step index; kind word KICK/SNARE/HAT/GHOST/CRASH). With no step selected: `PICK A STEP` and the faders are disabled.
- Faders: PITCH −12..+12 (display `+3`, `-0` at 0), VOLUME 0..100 % (display `90`), LENGTH 10..100 % (display `100`).
- Keys: BACKWARDS toggle (lamp shows state), HEAR (go variant), RESET (dark; resets pitch/volume/length/reverse to `emptyStep()` values).
- Help copy under PITCH (plain, from the spec): "Higher plays faster too. That's the classic jungle sound."
- Ruling recorded here: tweaks live **per step**, not per slice. Each hit can be different, which covers both spec bullets (5.3 per-slice settings and 5.4 per-step tweaks) with one control set. Per-slice defaults are out of scope this phase.

- [ ] **Step 1: Failing tests:**
  - `Fader`: ArrowUp at value 0 (step 1) calls `onChange(1)` and then `onCommit(1)` on keyup. Home → `min`. The slider has `aria-valuenow`.
  - `SlicePanel` with `step=null` → text `PICK A STEP`, and the sliders are disabled.
  - With a step at index 2: the title contains `STEP 1.3`. Clicking BACKWARDS calls `onPatch({reverse:true})`. RESET calls `onReset`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit: `feat(ui): slice panel with faders`.

---

### Task 10: Transport row, step section, keyboard, wiring

**Files:**
- Create: `src/ui/panel/TransportRow.tsx`, `src/ui/panel/StepSection.tsx`, `src/ui/panel/useKeyboard.ts`, `src/ui/panel/steps.test.tsx`, `src/ui/panel/keyboard.test.tsx`
- Modify: `src/App.tsx`, `src/App.test.tsx`, `src/App.strict.test.tsx`, `BOARD.md`
- Delete: `src/ui/TransportBar.tsx`, `src/ui/TransportBar.test.tsx` (move their Space and focus tests into `keyboard.test.tsx`)

**Interfaces:**
- Produces:
  ```ts
  function TransportRow(props: { tempo: number; swing: number; current: PatternId; bars: PatternBars; canUndo: boolean;
    dispatch(a: SongAction): void }): JSX.Element
     // TEMPO <Led> + UP/DOWN (±1 BPM; Shift ±0.1); SWING <Led> (percent) + UP/DOWN (±1 %); PATTERN A B C (lamps);
     // BARS 1 2 4 (lamps); VARY (go; dispatch vary with seed Date.now()); UNDO (dark, disabled when !canUndo)
  function StepSection(props: { pattern: Pattern; slices: Slice[]; selected: number | null; playing: number | null; viewBar: number;
    hasBreak: boolean; onSelect(i: number): void; onViewBar(b: number): void; onPlay(): void; onStop(): void; isPlaying: boolean }): JSX.Element
     // lane overview (all bars, pictograms), 16 step keys for viewBar with lamp = playing step, tag display "pictogram + 2-digit slice",
     // REV/+n tag, selected = 'sel' variant, muted = hazard; beat brackets; BAR keys (one per pattern bar); START/STOP big keys; legend
  function useKeyboard(handlers: { togglePlay(): void; undo(): void; redo(): void; clearSelected(): void; muteSelected(): void;
    selectPrev(): void; selectNext(): void }): void
     // Space toggle (ignored in inputs; no repeat; preventDefault); Cmd/Ctrl+Z undo; Cmd/Ctrl+Shift+Z redo;
     // Delete/Backspace clear; M mute; ←/→ move selection
  ```
- App wiring:
  - `useSong()`; selection state (`selected` step); `viewBar`.
  - Clicking a slice in the waveform with a step selected dispatches `setStep {slice: i}` and auditions it. With no step selected, it only auditions.
  - `engine.setSong(song)` on every change. `engine.onStep` sets `playing`, and `viewBar` follows the playhead while playing.
  - Wrap the layout in `<Chassis>` with the v3 grid.
- Without a break: the step keys are disabled, the steps show `--`, and the window shows `EmptyWindow`.

- [ ] **Step 1: Failing tests:**
  - `StepSection`:
    - 2-bar pattern → 2 BAR keys and 16 step keys.
    - Clicking step 3 calls `onSelect(2)`. With `viewBar=1`, clicking step 1 calls `onSelect(16)`.
    - With `playing=5` the 6th lamp is lit.
    - A muted step has class `mute`.
    - `hasBreak=false` → the step keys are disabled.
  - `keyboard.test.tsx`:
    - Space toggles. Space while an `<input>` is focused does not. A repeated keydown is ignored.
    - Meta+Z calls undo, Meta+Shift+Z calls redo. Delete calls `clearSelected`, M calls `muteSelected`.
  - `TransportRow`:
    - UP at 185 stays 185 (clamp happens via the reducer; assert the dispatch is `setTempo 186` and that the reducer test already clamps). SWING UP at 30 % dispatches 0.31, and the reducer clamps it to 0.3.
    - UNDO is disabled when `canUndo=false`.
  - `App.strict.test.tsx` still passes: exactly one schedule under StrictMode after Play.
- [ ] **Step 2–4:** FAIL → implement → `npm test` all PASS, `npm run build` passes, `npx oxlint src` is clean.
- [ ] **Step 5: Manual check** (owner listens):
  - `npm run dev`, load the Amen, press START. It plays in order, pitched up to 170.
  - Click steps, click slices to assign, press VARY, then UNDO.
  - BACKWARDS, PITCH and LENGTH change the hit as you hear it.
  - Switch patterns A/B/C and bars 1/2/4 while playing.
  - Screenshot at 1440×900 and compare against `design/mockups/v3/chop-groove.html`. Name what matches and what doesn't, per DESIGN.md "How to work".
- [ ] **Step 6:** Update `BOARD.md`: move the Phase 1 cards to Done. Next: Phase 2 plan, plus `/unslop` pass on the real screen. Commit: `feat: chop & groove playable panel`.
