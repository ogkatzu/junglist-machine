# Phase 0 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A running browser app with a song data model, an audio engine on Tone.js, and a transport bar (play/stop, tempo, Space key) that plays an accented metronome click at 170 BPM.

**Architecture:** The song is a plain JSON-serializable data model (`src/model`). The audio engine (`src/audio`) wraps Tone.js behind a small interface and only schedules on the audio clock. The UI (`src/ui`) edits the model and talks to the engine through that interface, so UI tests use a fake engine and never need real audio.

**Tech Stack:** Node 24, Vite (react-ts template), React, TypeScript, Tone.js, Vitest + @testing-library/react + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-14-jungelist-machine-design.md`

## Global Constraints

- Desktop browser app, Chrome on macOS primary target. TypeScript.
- Local-first: no backend, no accounts, works offline.
- Default tempo **170 BPM**, range **150–185**. Default key **A minor**. Default swing subtle (use **10%**; range 0–30%).
- Scales: `natural-minor`, `dorian`, `major`; 12 roots.
- All sound is scheduled on the audio clock (Tone.js Transport), never triggered from UI timers.
- **Space** always plays/stops.
- Plain UI language, no jargon; no copyrighted audio bundled.
- Song model must be JSON-serializable (no class instances, functions, or `undefined`-dependent fields).

## Review Focus

1. **Space typed while the tempo field is focused** → types into the field (or does nothing), does not toggle playback. Test in Task 4.
2. **Tempo field gets empty, non-numeric or out-of-range input (e.g. `""`, `abc`, `300`, `90`)** → engine never receives NaN; value clamps to 150–185 on commit; field shows the clamped value. Tests in Tasks 2 and 4.
3. **Rapid Play/Stop/Play** → exactly one click schedule exists (no doubled metronome). Test in Task 3.
4. **Stop then Play** → restarts from bar 1, first click is the accented one. Test in Task 3.
5. **Tempo change while playing** → applied live without stopping. Test in Task 3.

---

## File Structure

```
package.json, vite.config.ts, tsconfig*.json, index.html   (Task 1, from Vite template)
src/main.tsx                      entry (template)
src/App.tsx                       wires engine + model + TransportBar (Task 4)
src/test/setup.ts                 testing-library jest-dom setup (Task 1)
src/model/song.ts                 Song types + createSong + setTempo + clampTempo (Task 2)
src/model/song.test.ts
src/audio/engine.ts               AudioEngine interface + ToneEngine implementation (Task 3)
src/audio/metronome.ts            pure: isAccent(beatIndex) (Task 3)
src/audio/engine.test.ts          ToneEngine against a mocked 'tone' module
src/ui/TransportBar.tsx           play/stop button, tempo field, Space key (Task 4)
src/ui/TransportBar.test.tsx
BOARD.md                          updated in Task 4
```

---

### Task 1: Project scaffold + git + test runner

**Files:**
- Create: Vite react-ts template files at repo root, `src/test/setup.ts`, `.gitignore` (template's, plus `.remember/`)
- Modify: `package.json` (scripts), `vite.config.ts` (vitest config)

**Interfaces:**
- Produces: `npm test` (runs `vitest run`), `npm run dev`, `npm run build`; jsdom environment with `@testing-library/jest-dom` matchers.

- [ ] **Step 1:** `git init` in `/Users/skatz/jungelist-machine`; create branch `main`.
- [ ] **Step 2:** Scaffold into the existing folder: `npm create vite@latest . -- --template react-ts` (keep existing `docs/`, `BOARD.md`, `.claude/`, `.remember/`). Delete template demo content (`App.css` counter, `assets/react.svg`) and make `App.tsx` render `<h1>Jungelist Machine</h1>`.
- [ ] **Step 3:** `npm i tone` and `npm i -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`.
- [ ] **Step 4:** Configure Vitest in `vite.config.ts` (`test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'], globals: true }`, using `/// <reference types="vitest/config" />`); `setup.ts` imports `@testing-library/jest-dom/vitest`. Add script `"test": "vitest run"`.
- [ ] **Step 5:** Write smoke test `src/App.test.tsx`: renders `<App/>`, expects heading text `Jungelist Machine`.
- [ ] **Step 6:** Run `npm test` → 1 passed. Run `npm run build` → succeeds with no type errors.
- [ ] **Step 7:** Commit: `chore: scaffold vite react-ts app with vitest` (include `docs/`, `BOARD.md`; add `.remember/` to `.gitignore`).

---

### Task 2: Song data model

**Files:**
- Create: `src/model/song.ts`, `src/model/song.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type NoteName = 'C'|'C#'|'D'|'D#'|'E'|'F'|'F#'|'G'|'G#'|'A'|'A#'|'B';
  export type ScaleName = 'natural-minor'|'dorian'|'major';
  export interface Song {
    version: 1;
    name: string;
    tempo: number;        // BPM, 150–185
    swing: number;        // 0–0.3
    key: { root: NoteName; scale: ScaleName };
  }
  export const TEMPO_MIN = 150, TEMPO_MAX = 185, DEFAULT_TEMPO = 170;
  export function createSong(name?: string): Song;            // default name 'Untitled'
  export function clampTempo(bpm: number): number;            // NaN/non-finite → DEFAULT_TEMPO; rounds to 1 decimal
  export function setTempo(song: Song, bpm: number): Song;    // returns new object, input untouched
  ```

- [ ] **Step 1: Write failing tests** in `song.test.ts`:
  - `createSong()` → `{version:1, name:'Untitled', tempo:170, swing:0.1, key:{root:'A', scale:'natural-minor'}}` (`toEqual`).
  - `JSON.parse(JSON.stringify(createSong('x')))` `toEqual` `createSong('x')`.
  - `clampTempo(200)===185`, `clampTempo(90)===150`, `clampTempo(NaN)===170`, `clampTempo(Infinity)===170`, `clampTempo(172.345)===172.3`.
  - `setTempo(s, 300).tempo===185` and original `s.tempo===170` (immutability).
- [ ] **Step 2:** `npx vitest run src/model` → FAIL (module not found).
- [ ] **Step 3:** Implement `src/model/song.ts` per the interface.
- [ ] **Step 4:** `npx vitest run src/model` → all pass.
- [ ] **Step 5:** Commit: `feat(model): song model with tempo clamping`.

---

### Task 3: Audio engine + metronome

**Files:**
- Create: `src/audio/metronome.ts`, `src/audio/engine.ts`, `src/audio/engine.test.ts`

**Interfaces:**
- Consumes: `clampTempo` from `src/model/song.ts`.
- Produces:
  ```ts
  // metronome.ts
  export function isAccent(beatIndex: number): boolean;  // true when beatIndex % 4 === 0 (4/4)

  // engine.ts
  export interface AudioEngine {
    play(): Promise<void>;     // awaits Tone.start(), resets position to 0, starts transport; no-op if already playing
    stop(): void;              // stops transport, position back to 0
    setTempo(bpm: number): void; // clamps via clampTempo, sets transport bpm live
    isPlaying(): boolean;
  }
  export function createToneEngine(): AudioEngine;
  ```
- Behaviour: the metronome click is scheduled **once** at engine creation with `getTransport().scheduleRepeat(cb, '4n', 0)`; the callback counts beats from transport position (or a counter reset on `stop`) and triggers a short `Tone.MembraneSynth` (or `Tone.Synth`) note — accent: higher pitch (`C6`) and louder; other beats `C5`, quieter — at the callback's `time` argument. Because scheduling happens once, Play/Stop never adds schedules.

- [ ] **Step 1: Write failing tests.** `metronome`: `isAccent(0)`, `isAccent(4)`, `isAccent(8)` true; `isAccent(1..3)` false. `engine.test.ts` with `vi.mock('tone', ...)` providing a fake transport (`bpm.value`, `start`, `stop`, `position`, `state`, `scheduleRepeat` spy) and a fake synth with a `triggerAttackRelease` spy:
  - `play()` calls `Tone.start` before `transport.start`.
  - `play(); stop(); play(); play()` → `scheduleRepeat` called exactly **1** time total; `transport.start` called 2 times (second `play()` while playing is a no-op).
  - after `stop()` then `play()`, invoking the scheduled callback once triggers the **accent** note (`C6`).
  - `setTempo(175)` while playing → `bpm.value===175` and `transport.stop` not called; `setTempo(NaN)` → `bpm.value===170`.
  - new engine → `bpm.value===170`.
- [ ] **Step 2:** `npx vitest run src/audio` → FAIL.
- [ ] **Step 3:** Implement `metronome.ts` and `engine.ts`.
- [ ] **Step 4:** `npx vitest run src/audio` → all pass.
- [ ] **Step 5:** Commit: `feat(audio): tone engine with metronome click`.

---

### Task 4: Transport bar UI + wiring + board

**Files:**
- Create: `src/ui/TransportBar.tsx`, `src/ui/TransportBar.test.tsx`
- Modify: `src/App.tsx`, `src/App.test.tsx`, `BOARD.md`

**Interfaces:**
- Consumes: `AudioEngine` (Task 3), `Song`, `setTempo`, `clampTempo`, `createSong` (Task 2).
- Produces:
  ```ts
  export function TransportBar(props: {
    engine: AudioEngine;
    tempo: number;
    onTempoChange(bpm: number): void;  // receives clamped value only
  }): JSX.Element;
  ```
- UI copy: button label **"Play"** / **"Stop"** (toggles), tempo field labelled **"Tempo"** (number input, `aria-label="Tempo"`), suffix "BPM".
- Tempo field commits on blur or Enter: value is clamped, `onTempoChange` called, field shows clamped value. While typing, raw text is kept locally (no engine calls).
- Space: a `keydown` listener on `window` toggles play/stop and `preventDefault`s — **ignored** when `event.target` is an `input`, `textarea`, `select`, or contentEditable.
- `App.tsx`: holds `song` in `useState(createSong())`, creates one engine (`useRef`/`useMemo`, created lazily), calls `engine.setTempo` when `song.tempo` changes, renders title + `<TransportBar/>`.

- [ ] **Step 1: Write failing tests** (`TransportBar.test.tsx`, fake engine object implementing `AudioEngine` with spies):
  - click "Play" → `engine.play` called; button now reads "Stop"; click → `engine.stop` called.
  - press Space on `document.body` → `engine.play` called; press again → `engine.stop`.
  - focus Tempo field, type a space → `engine.play` **not** called.
  - type `300` + Enter → `onTempoChange(185)`, field shows `185`.
  - type `90` + blur → `onTempoChange(150)`.
  - clear the field (empty) + blur → `onTempoChange` **not called**, field shows the previous tempo (`170`). Same for text that doesn't parse as a number.
  - Update `App.test.tsx`: mock `src/audio/engine` `createToneEngine` with a fake; renders "Play" button and Tempo field showing `170`.
- [ ] **Step 2:** `npm test` → new tests FAIL.
- [ ] **Step 3:** Implement `TransportBar.tsx` and wire `App.tsx`. Minimal neutral styling only (look & feel is decided in Phase 1).
- [ ] **Step 4:** `npm test` → all pass; `npm run build` → succeeds.
- [ ] **Step 5: Manual check** — `npm run dev`, open in Chrome: Play → hear accented click every bar at 170 BPM; change tempo to 175 while playing → speeds up without stopping; Space toggles; Space inside Tempo field does not.
- [ ] **Step 6:** Update `BOARD.md`: move Phase 0 cards to Done; move "Decide look & feel (mockups)" and "Write Phase 1 plan" to Next.
- [ ] **Step 7:** Commit: `feat(ui): transport bar with play/stop, tempo and space key`.
