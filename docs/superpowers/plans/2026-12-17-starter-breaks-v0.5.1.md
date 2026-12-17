# v0.5.1 Starter breaks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Two built-in Amen breaks, loadable from the empty waveform screen.
**Architecture:** Static files in `public/breaks/`, listed in `src/audio/starters.ts`, fetched and handed to the existing `loadFile`.
**Tech Stack:** Vite 8, React 19, TypeScript, Vitest + Testing Library.
**Spec:** docs/superpowers/specs/2026-12-17-starter-breaks-v0.5.1-design.md

## Global Constraints
- Version 0.5.1, with a CHANGELOG entry. TDD.
- URLs use `import.meta.env.BASE_URL`, never a path starting with `/`.
- DESIGN.md is binding, and the empty screen is checked on a 1440×900 screenshot.
- The error copy is exact: `Couldn't load that break. Check your connection and try again.`

## Review Focus
1. **Fetch fails or returns 404:** a plain message, no stuck state, and pressing again retries.
2. **Two presses in quick succession:** the second press wins, or both finish without leaving a mixed state.
3. **The base path:** under `BASE_PATH=/junglist-machine/`, the URL carries that prefix.

### Task 1: Starter breaks
**Files:**
- Create `public/breaks/amen-165.wav`, `public/breaks/amen-170.wav`, `public/breaks/LICENSE.md`, `src/audio/starters.ts` and `src/audio/starters.test.ts`.
- Modify `src/ui/panel/EmptyWindow.tsx`, `src/App.tsx`, `src/ui/panel/panel.css`, `src/ui/panel/loading.test.tsx` and `src/App.test.tsx`.

**Interfaces — Produces:**
- `STARTER_BREAKS: { label: string; file: string }[]`
- `starterUrl(file: string, base = import.meta.env.BASE_URL): string`
- `EmptyWindow` gains a prop `onStarter(file: string): void`.

- [ ] Tests (fail first):
  - `starterUrl('amen-165.wav', '/junglist-machine/')` is `/junglist-machine/breaks/amen-165.wav`.
  - The empty window shows AMEN 165 and AMEN 170, and pressing one calls `onStarter('amen-165.wav')`.
  - App: pressing AMEN 165 fetches its URL and loads it, so the cartridge reads `AMEN 165` and the waveform shows.
  - A failed fetch shows the error copy.
- [ ] Implement it. Copy the two files, then commit `feat: built-in starter breaks`.

### Task 2: Version and docs
- [ ] Version 0.5.1, CHANGELOG `[0.5.1]`, README (status line and starter breaks), BOARD (v0.5 Done, starter task ticked). Commit `chore: v0.5.1`.

## Final
A whole-branch review and one fix pass, then the hand-off.
