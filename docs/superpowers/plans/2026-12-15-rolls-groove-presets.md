# Rolls & Groove Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-step rolls (×1–×4) and 8 role-based groove presets with "steady random" takes, shipped as v0.3.0.

**Architecture:**
- Rolls are a new optional `Step.roll` field.
  - A pure `rollHits()` in `src/audio/hits.ts` turns one planned hit into its evenly spaced repeats.
  - The engine schedules them in the groove and in audition.
- Presets live in a new pure module `src/model/grooves.ts`. It holds the role grids, a grid parser, `fillGroove()` (first take) and `dealGroove()` (seeded fresh take).
- One new reducer action, `groove`, picks between the two by comparing with the pattern's stored `preset` id.
- A new `GroovePanel` component dispatches that action.

**Tech Stack:** TypeScript, React 19, Tone.js 15, Vitest + Testing Library (existing).

**Spec:** `docs/superpowers/specs/2026-12-15-rolls-groove-presets-design.md` (parent spec: `docs/superpowers/specs/2026-12-14-jungelist-machine-design.md`; UI rules: `design/DESIGN.md`).

## Global Constraints

- Work on branch `v0.3-rolls-grooves`, never on `main`.
- TDD for every behaviour: write the test, watch it fail, implement, watch it pass, then run the full suite (`npm test`).
- The song stays plain JSON. Every edit goes through `applySongAction`, so it is one undo step. A no-op returns the same object.
- Roll gain: hit *i* (counting from 0) plays at `gain × 0.85^i`. A roll hit lasts at most one roll gap (only when roll > 1).
- Preset volumes: K, S and C at 0.9; g at 0.45; H at 0.6. Pitch 0, not reversed, not muted, roll 1 unless the grid says otherwise.
- Fallbacks:
  - g → first snare at 0.45;
  - h → first ghost → first snare at 0.45 (a hat that falls back keeps the ghost volume of 0.45);
  - c → first kick;
  - k → slice 0;
  - s → the first slice that isn't a kick, else slice 0.
- Pattern length: 1 bar = the preset's bar 1; 2 bars = as written; 4 bars = the two bars twice.
- Steady random keeps every K, S and C position and the bar-start step. Ghosts:
  - each ghost has a 25% chance to drop, and a 25% chance to move ±1 onto a step that is empty in the grid;
  - up to 2 new ghosts on empty odd steps, each with probability 1/3;
  - a 50% chance that one g or S step not on a bar start gets roll 2 or 3.
- UI copy follows DESIGN.md: silkscreen strip titles, uppercase key labels. Key names under the keys: `AMEN 2-STEP HALF THINK CHOP GHOST SPARSE FILL`.
- Version 0.3.0: `package.json`, `CHANGELOG.md`, git tag `v0.3.0` (the tag only after merge, when the owner asks).
- Lint (`npx oxlint src`) and `npx tsc -b` stay clean.

## Review Focus

1. **A break with missing kinds** (no snares or no ghosts tagged, or only one slice). Every role step in a preset must still get a slice; none is left silent. Pinned in Task 3: `fills every role even when kinds are missing`, `a one-slice break fills every role with slice 0`.
2. **Rolls with swing and with a hit on the next step.** Roll hits stay inside their own step. The next step's hit chokes the last roll hit cleanly. Pinned in Task 1 (`roll hits stay inside the step`) and the engine test `a roll is choked by the next step`.
3. **Pressing a preset after changing the chop** (the slice count changes). The take uses the current slices and never points at a slice index that no longer exists. Pinned in Task 4: `a groove after re-chopping only uses existing slices`.
4. **Undo after a preset or a deal** restores the exact previous pattern, including its lamp (`preset`). Pinned in Task 4.
5. **No break loaded.** The groove action does nothing, and the keys are disabled. Pinned in Tasks 4 and 5.

---

### Task 1: Rolls in the model and the engine

**Files:**
- Modify: `src/model/pattern.ts`
- Modify: `src/audio/hits.ts`
- Modify: `src/audio/engine.ts`
- Test: `src/model/pattern.test.ts`, `src/audio/hits.test.ts`, `src/audio/engine.test.ts`

**Interfaces:**
- Produces:
  - `export type Roll = 1 | 2 | 3 | 4`
  - `Step.roll?: Roll`. Optional, so older step literals and future saved songs stay valid; `undefined` means 1.
  - `emptyStep()` now includes `roll: 1`.
  - `updateStep` clamps `roll` to an integer in 1..4.
  - `export function rollHits(hit: Hit, stepSec: number, roll: number): { delay: number; hit: Hit }[]` in `hits.ts`.

- [ ] **Step 1: Write failing model tests** (`pattern.test.ts`)
  - Update the existing `emptyStep` expectation to include `roll: 1`.
  - Add `updateStep clamps roll`: `updateStep(p, 0, { roll: 7 as Roll }).steps[0].roll === 4`; `{ roll: 0 }` → 1; `{ roll: 2.6 }` → 3.

- [ ] **Step 2: Write failing `rollHits` tests** (`hits.test.ts`)
  - `roll 1 returns the hit unchanged`: `rollHits(h, 0.088, 1)` equals `[{ delay: 0, hit: h }]`. The duration is NOT capped.
  - `a ×3 roll spaces hits a third of a step apart and fades them`: with `h = { offset: 1, duration: 0.2, rate: 1, reverse: false, gain: 0.9 }` and `stepSec = 0.09`:
    - delays `[0, 0.03, 0.06]`;
    - gains `[0.9, 0.765, 0.65025]` (toBeCloseTo);
    - each duration `0.03` (a gap of 0.03 s × rate 1).
  - `roll gap is converted to buffer time by rate`: with `rate: 2`, a ×2 roll over `stepSec 0.1` gives each hit duration `min(0.2, 0.05 × 2) = 0.1`.
  - `roll hits stay inside the step`: for every roll in 2..4, the last delay plus its duration ÷ rate is ≤ `stepSec`.

- [ ] **Step 3: Run the tests to verify they fail**
  - Run: `npx vitest run src/model/pattern.test.ts src/audio/hits.test.ts`
  - Expected: FAIL. The `roll` field doesn't exist yet and `rollHits` isn't exported.

- [ ] **Step 4: Implement** `Roll`, `Step.roll`, `emptyStep`, `updateStep` clamping (`pattern.ts`) and `rollHits` (`hits.ts`)
  - When roll > 1, duration = `min(hit.duration, (stepSec / roll) * hit.rate)`.

- [ ] **Step 5: Run the tests to verify they pass**
  - Run: same as Step 3.
  - Expected: PASS.

- [ ] **Step 6: Write failing engine tests** (`engine.test.ts`, using the existing Tone fake and its `sources`)
  - `a ×3 roll plays three sources across one step`: pattern step 0 = `{ slice: 0, roll: 3 }` and the rest empty, swing 0.
    - After one 16th tick: 3 sources.
    - Their start times are `t`, `t + step/3`, `t + 2·step/3` (step = `stepDuration(tempo)`).
    - Their gains fall by 0.85 each.
  - `a roll is choked by the next step`: step 0 = roll 2 and step 1 = a hit. Source 1 (the second roll hit) has its end at or before step 1's start, so `stop` is NOT called on it (the existing `voiceEnd` rule).
  - `audition plays the roll`: `engine.audition({ ...emptyStep(), slice: 0, roll: 4 }, slice)` makes 4 sources.

- [ ] **Step 7: Run to verify they fail**
  - Run: `npx vitest run src/audio/engine.test.ts`
  - Expected: FAIL (1 source instead of 3 or 4).

- [ ] **Step 8: Implement in `engine.ts`**
  - In `scheduleGroove` and `audition`: after `planHit`, loop over `rollHits(hit, stepDuration(s.tempo), step.roll ?? 1)`.
  - For each, `choke(at + delay)`, then `voice = sound(r.hit, at + delay)`.

- [ ] **Step 9: Run the full suite**
  - Run: `npm test`
  - Expected: all pass. Fix any `toEqual` step literals that now miss `roll` by adding `roll: 1`. Don't loosen the assertions.

- [ ] **Step 10: Commit**
  - `git commit -m "feat(audio): step rolls ×2–×4"`

### Task 2: Roll controls on the panel

**Files:**
- Modify: `src/ui/panel/SlicePanel.tsx`, `src/ui/panel/StepSection.tsx`, `src/App.tsx`, `src/ui/panel/panel.css`
- Test: `src/ui/panel/slicepanel.test.tsx`, `src/ui/panel/steps.test.tsx`

**Interfaces:**
- Consumes: `Step.roll`, `Roll` (Task 1).
- Produces:
  - SlicePanel gets a ROLL key (accessible name `ROLL`). It calls `onPatch({ roll: next })`, where next cycles 1→2→3→4→1.
  - The label under the key reads `ROLL ×N`.
  - The key's lamp is lit when roll > 1.

- [ ] **Step 1: Write failing tests**
  - `slicepanel.test.tsx`:
    - `ROLL cycles the roll`: with a step at roll 4, pressing `ROLL` calls `onPatch` with `{ roll: 1 }`; at roll 1 → `{ roll: 2 }`.
    - The text `ROLL ×4` is shown.
    - `ROLL` is disabled when no step is picked.
  - `steps.test.tsx`: `a rolling step shows its roll`: a step with `roll: 3` shows the tag `×3`. The roll tag takes priority over the pitch tag and comes after REV, so a reversed roll-3 step shows `REV` and `×3` in two tags, or `REV×3` in one; pick one and assert it.
  - `RESET clears the roll`: in `App.test.tsx`, or by asserting the `onReset` patch in App. App's onReset now also sends `roll: 1`.

- [ ] **Step 2: Run to verify they fail**
  - Run: `npx vitest run src/ui/panel src/App.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement**
  - Add the ROLL `Key` in `.sidekeys`, between BACKWARDS and HEAR, in the same style as BACKWARDS.
  - Extend `tweakTag` in StepSection.
  - App `onReset` destructures `roll` from `emptyStep()`.
  - Fit any CSS changes to the existing `.sidekeys` column (DESIGN.md: keys keep their 4px lip).

- [ ] **Step 4: Run the full suite**
  - Run: `npm test && npx tsc -b && npx oxlint src`
  - Expected: all pass, clean.

- [ ] **Step 5: Commit**
  - `git commit -m "feat(ui): ROLL key and roll tags"`

### Task 3: Groove presets module

**Files:**
- Create: `src/model/grooves.ts`
- Modify: `src/model/vary.ts` (export `isProtected`)
- Test: `src/model/grooves.test.ts`

**Interfaces:**
- Consumes: `Pattern`, `Step`, `emptyStep`, `STEPS_PER_BAR`, `PatternBars`, `originalOrderPattern` (`pattern.ts`); `Slice`, `SliceKind` (`breakInfo.ts`); `mulberry32`, `isProtected` (`vary.ts`).
- Produces:
  - `export type GrooveId = 'amen' | 'two-step' | 'half' | 'think' | 'chop' | 'ghost' | 'sparse' | 'fill'`
  - `export const GROOVES: { id: GrooveId; key: string; name: string }[]`, in the spec's table order, with key labels `AMEN 2-STEP HALF THINK CHOP GHOST SPARSE FILL`.
  - `export type Role = 'k' | 's' | 'g' | 'h' | 'c'`
  - `export function parseBar(bar: string): ({ role: Role; roll: Roll } | null)[]`: exactly 16 entries; throws on any other count. Uppercase `K S H C` and lowercase `g` map to roles. A digit after a role sets the previous step's roll.
  - `export interface BreakShape { durationSec: number; bars: number }`
  - `export function fillGroove(id: GrooveId, slices: Slice[], bars: PatternBars, brk: BreakShape): Pattern`
  - `export function dealGroove(id: GrooveId, slices: Slice[], bars: PatternBars, brk: BreakShape, rand: () => number): Pattern`
  - Both return `{ bars, steps, preset: id }`. `Pattern.preset?: GrooveId` is added in `pattern.ts`, imported as a type only to avoid a cycle, or `GrooveId` is declared in `pattern.ts` and re-exported from `grooves.ts`.

Grids (copied verbatim from the spec):
```
two-step  K...S.....K.S... | K...S..g..K.S.g.
half      K.......S....... | K.....K.S.....g.
think     K.HgS.H.K.HgS.Hg | K.HgS.H.K.HgSgHg
chop      K.g.S.gSK.KgS.gK | K.g.S.gS..KgS.S2S3
ghost     K.g.S..g.gK.S.g. | K.g.S..g.gK.Sgg2.
sparse    C............... | ........S.......
fill      K...S.....K.S... | K...S.S.SgS.S2S3S4S4
```

- [ ] **Step 1: Write failing tests** (`grooves.test.ts`)

  Fixture `amenish`: 16 slices of kinds `k k s g h g s k k s g h g s k c`, each 0.1 s long starting at `i × 0.1`; `brk = { durationSec: 1.6, bars: 1 }`.

  - `parseBar reads roles, rests and rolls`: `parseBar('K.g.S.gS..KgS.S2S3')` has length 16; index 14 = `{ role: 's', roll: 2 }`; index 15 = `{ role: 's', roll: 3 }`; index 1 = `null`. `parseBar('K...')` throws.
  - `every grid bar has 16 steps`: every preset parses without throwing. Do this through an exported `GRIDS: Record<Exclude<GrooveId,'amen'>, [string, string]>`.
  - `two-step first take puts the first kick and first snare on the skeleton`: `fillGroove('two-step', amenish, 2, brk)`:
    - steps 0, 10, 16 and 26 have slice 0, the first kick;
    - steps 4, 12, 20 and 28 have slice 2, the first snare;
    - steps 23 and 30 have slice 3, the first ghost, at volume 0.45;
    - every other step has `slice === null`;
    - `preset === 'two-step'`.
  - `hats play at 0.6, kicks and snares at 0.9`: check on `think`.
  - `fill ends in a ×4 snare roll`: steps 30 and 31 have roll 4; step 29 has roll 3.
  - `1 bar uses bar 1; 4 bars plays both bars twice`: `fillGroove('half', amenish, 1, brk).steps` has length 16 and equals bar 1. For 4 bars, steps 32–63 deep-equal steps 0–31.
  - `amen first take is the break in order`: `fillGroove('amen', amenish, 2, brk).steps` equals `originalOrderPattern(2, starts, 1.6, 1).steps`.
  - `fills every role even when kinds are missing`: with slices of kinds `k k k`, every role step in every preset has a non-null slice. The snare fallback is slice 0, since no slice isn't a kick.
  - `a one-slice break fills every role with slice 0`.
  - `dealing keeps the skeleton`: for every role preset and seeds 1..40:
    - the set of indices holding K, S or C roles, read from the grid, all have non-null slices of the right kind (with the amenish fixture);
    - step 0's slice is a kick;
    - no step outside the grid's positions, the ±1 ghost moves and the odd-step additions holds a slice.
  - `dealing varies the take`: across seeds 1..40 of `ghost`, at least 2 distinct `JSON.stringify(steps)` results.
  - `dealing is reproducible`: same seed gives a deep-equal result.
  - `dealing adds at most one roll, never on a bar start`: for `two-step` (no grid rolls) across seeds 1..40, at most one step has roll > 1, and it isn't at index % 16 === 0.
  - `amen deal keeps protected steps`: `dealGroove('amen', …)` leaves every `isProtected` step identical to the first take.

- [ ] **Step 2: Run to verify they fail**
  - Run: `npx vitest run src/model/grooves.test.ts`
  - Expected: FAIL. The module isn't found.

- [ ] **Step 3: Implement `grooves.ts`**
  - `firstOf(kind)` returns the lowest index with that kind.
  - `pickSlice(role, slices, rand?)` applies the fallbacks from Global Constraints. With `rand`, it picks a random slice of the role's kind, else the first.
  - Ghost moves happen before the new ghosts are added, so a moved ghost can't land on a new ghost. Draw all random numbers in index order so seeds reproduce.
  - The AMEN deal: each non-null, non-protected step has a 50% chance to swap to a random slice of the same kind.

- [ ] **Step 4: Run to verify they pass**
  - Run: same as Step 2.
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git commit -m "feat(model): role-based groove presets with steady-random takes"`

### Task 4: The `groove` action

**Files:**
- Modify: `src/state/songReducer.ts`
- Test: `src/state/state.test.ts`

**Interfaces:**
- Consumes: `fillGroove`, `dealGroove`, `GrooveId` (Task 3); `mulberry32`.
- Produces: `SongAction` gains `{ type: 'groove'; id: GrooveId; seed: number }`.
  - With no break: return `s` unchanged.
  - If the current pattern's `preset === id`: replace it with `dealGroove(id, s.slices, p.bars, s.break, mulberry32(a.seed))`.
  - Otherwise: replace it with `fillGroove(id, s.slices, p.bars, s.break)`.

- [ ] **Step 1: Write failing tests** (`state.test.ts`, with the existing load helpers)
  - `groove writes the preset into the current pattern`: after loading, `groove two-step` gives pattern A `preset === 'two-step'`, and step 4 is a snare slice.
  - `pressing the same groove again deals a take`: the second `groove two-step` with seed 7 gives a deep-equal result to `dealGroove(... mulberry32(7))`, and `preset` stays `'two-step'`.
  - `a groove is one undo step and undo restores the lamp`: pattern before (no preset) → groove → deal → undo gives the first take with `preset 'two-step'`; undo again gives the original pattern with `preset` undefined.
  - `groove without a break does nothing`: `applySongAction(createSong(), { type: 'groove', id: 'half', seed: 1 })` returns the same object.
  - `a groove after re-chopping only uses existing slices`: load 16 slices → `setChop` 8 (8 slices) → `groove chop`. Every non-null `slice` is < 8.
  - `groove keeps the pattern length`: with pattern A set to 4 bars, `groove half` gives 64 steps.
  - `groove only touches the current pattern`: B is unchanged.

- [ ] **Step 2: Run to verify they fail**
  - Run: `npx vitest run src/state/state.test.ts`
  - Expected: FAIL (unknown action / type error).

- [ ] **Step 3: Implement the `groove` case.** `setChop`'s `remapPattern`, `setBars` and `vary` already spread `...p`, so `preset` survives them (check each).

- [ ] **Step 4: Run the full suite**
  - Run: `npm test && npx tsc -b`
  - Expected: all pass.

- [ ] **Step 5: Commit**
  - `git commit -m "feat(state): groove action — first take, then fresh takes"`

### Task 5: GROOVES plate on the panel

**Files:**
- Create: `src/ui/panel/GroovePanel.tsx`
- Modify: `src/App.tsx`, `src/ui/panel/panel.css`
- Test: `src/ui/panel/groovepanel.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `GROOVES`, `GrooveId` (Task 3); the `groove` action (Task 4).
- Produces: `GroovePanel({ current, disabled, onPick }: { current: GrooveId | null; disabled: boolean; onPick(id: GrooveId): void })`.
  - It renders a `.plate` with a `.strip` titled `GROOVES` and 8 `Key`s, each with `under` = the key label and `ariaLabel` = the full name (e.g. `Two-step roller`).
  - `title` = `Pick a groove. Press it again for a fresh take.`
  - The lamp and `pressed` are on for `current`.

- [ ] **Step 1: Write failing tests**
  - `groovepanel.test.tsx`:
    - `shows the eight grooves in order`: the accessible names in DOM order match `GROOVES.map(g => g.name)`.
    - `pressing a groove reports it`: clicking `Halftime` calls `onPick('half')`.
    - `the current groove is lit`: `aria-pressed` is true only on `current`.
    - `all keys are disabled without a break`.
  - `App.test.tsx`:
    - `picking a groove rewrites the steps`: load the test break, click `Two-step roller`, and step 5's accessible name contains the first snare's slice number.
    - Pressing it again with `Date.now` mocked to a fixed seed changes the steps or keeps the skeleton; assert that the step 5 name still contains a snare.

- [ ] **Step 2: Run to verify they fail**
  - Run: `npx vitest run src/ui/panel/groovepanel.test.tsx src/App.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wire App: `current={pattern.preset ?? null}`, `disabled={song.break === null}`, and `onPick={(id) => dispatch({ type: 'groove', id, seed: Date.now() })}`.
  - Placement, against DESIGN.md:
    - Put the plate in `rowB` after VARY/UNDO if it fits at the panel's designed width.
    - Otherwise put it as its own plate in `rowA` under the SLICE plate.
  - Keys use the same size as the pattern keys. The layout is two rows of four.

- [ ] **Step 4: Run the full suite + checks**
  - Run: `npm test && npx tsc -b && npx oxlint src`
  - Expected: all pass, clean.

- [ ] **Step 5: Visual check**
  - Load a break in the running dev server (http://localhost:5173), or in a temporary harness page with a synthetic break, as in Phase 1. Delete the harness afterwards, uncommitted.
  - Screenshot with `/Users/skatz/.claude/skills/impeccable/scripts/impeccable shot` at the panel's designed width.
  - Check:
    - nothing overflows its plate;
    - the strip title matches the others;
    - the lit key reads clearly;
    - the ROLL key and the step tags from Task 2 sit right.
  - Fix, re-shoot, and keep the final screenshot for the owner.

- [ ] **Step 6: Commit**
  - `git commit -m "feat(ui): GROOVES plate"`

### Task 6: Version and docs

**Files:**
- Modify: `package.json` (version `0.3.0`), `package-lock.json` (`npm install --package-lock-only`), `CHANGELOG.md`, `README.md` (Status line → v0.3.0), `BOARD.md`

- [ ] **Step 1: CHANGELOG.** Move nothing from Unreleased. Add `## [0.3.0] - <date> — Rolls & Groove Presets`, whose `### Added` covers:
  - rolls (×2–×4 per step, ROLL key, step tag);
  - 8 groove presets with their key names;
  - steady random (press the lit groove for a fresh take, keeps kicks and snares in place);
  - all undoable.

  Update the compare links (`[0.3.0]: …compare/v0.2.0...v0.3.0`, Unreleased from v0.3.0).
- [ ] **Step 2: Board.** Tick the three v0.3.0 sub-items. The card reads "built on branch `v0.3-rolls-grooves`, waiting on your listen test".
- [ ] **Step 3: Verify**
  - Run: `npm test && npm run build`
  - Expected: all pass, build OK.
- [ ] **Step 4: Commit**
  - `git commit -m "chore: v0.3.0 — changelog, readme, board"`
