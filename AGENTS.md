# AGENTS.md

Instructions for coding agents working in this repo. For what the app is and how to run it, read [README.md](README.md) first.

## What this is

Junglist Machine: a browser workstation for making 90s intelligent drum & bass and jungle, for people who don't read music. Local-first, no accounts, no backend. Desktop Chrome on macOS is the target.

Stack: Vite, React 19, TypeScript, Tone.js, Vitest + Testing Library (jsdom), oxlint.

## Commands

```bash
npm ci             # install (CI uses this; lockfile is committed)
npm run dev        # http://localhost:5173
npm test           # Vitest, all suites
npm run lint       # oxlint
npm run build      # tsc -b && vite build (this is the type check)
```

Before saying work is done, run all three of `npm run lint`, `npm test` and `npm run build`. CI runs the same three on every PR.

## Read before you change things

| Doing | Read first |
|---|---|
| Any UI or asset work | [design/DESIGN.md](design/DESIGN.md). It is binding, not a suggestion |
| Labels, copy, defaults, new controls | [PRODUCT.md](PRODUCT.md) (Product Principles: no jargon, genre-true defaults) |
| A new phase or feature | its GitHub issue (see Board below), the main [design spec](docs/superpowers/specs/2026-12-14-jungelist-machine-design.md), and the latest spec in `docs/superpowers/specs/` |

## Code map

```
src/
  model/    the song as plain JSON + pure functions (breakInfo, pattern, arrangement, grooves, vary, sanitize)
  state/    songReducer (every edit is a SongAction), history (undo/redo), useSong, useAutosave
  storage/  IndexedDB projects (store, idb) and .jungle project files (projectFile)
  audio/    Tone.js engine behind the AudioEngine interface, break loading, hit timing, drum analysis, starter breaks
  ui/panel/ the drum-machine panel components
  test/     setup.ts (jest-dom, no canvas in jsdom), fakeAudio.ts
```

Rules that keep this layout working:

- **Model is pure.** No React, Tone or DOM in `src/model/`. Functions take a value and return a new one; never mutate.
- **Every song edit goes through `songReducer`** as a typed `SongAction`, so undo/redo and autosave keep working. Don't set song state any other way.
- **Audio stays behind `AudioEngine`** (`src/audio/engine.ts`). UI and App talk to the interface, never to Tone directly. App tests mock `./audio/engine`.
- **Anything loaded from disk or IndexedDB goes through `model/sanitize.ts`** before use. Old saves and `.jungle` files must keep loading; when the song shape changes, update sanitize and add a test for the old shape.
- **Public assets use `import.meta.env.BASE_URL`**, never a leading `/` (e.g. `` `${import.meta.env.BASE_URL}img/x.png` ``). The site is served from `/junglist-machine/` on GitHub Pages; a hard-coded `/img/...` 404s there. `index.html` is rewritten by Vite and is fine.

## Tests

- Tests sit next to the code: `foo.ts` → `foo.test.ts`. App-level flows are `src/App.*.test.tsx`.
- jsdom has no canvas and no Web Audio. Use `src/test/fakeAudio.ts` for buffers, mock the engine, and use `fake-indexeddb` for storage tests.
- Write the failing test first for bug fixes and new model/reducer logic.
- React StrictMode is on. Effects that schedule audio must be safe to run twice (see `App.strict.test.tsx`).

## UI rules (short version; DESIGN.md has the full list)

- A 90s hardware drum-machine front panel: flat, high contrast, hard edges (radius 0 or 2px), bevels and wells for depth, never blurred shadows, never a flat modern SaaS look.
- Labels are small ALL CAPS plain words (CHOP, GROOVE, VARY, ARRANGE). No DAW jargon (quantize, ADSR, bus), no emoji.
- Numbers on displays use DSEG7; other text is Michroma / IBM Plex Mono.
- Motion is stepped or short linear. No springs or bounce.
- After a visual change, take a screenshot and compare it against the refs before calling it done.

## Board

Work is tracked in GitHub Issues and the [Junglist Machine project board](https://github.com/users/ogkatzu/projects/1), not in a file, so updating it never needs a commit and it is the same from every branch and worktree. Each phase is a milestone. The `owner` label marks things only the user can do; don't pick those up.

```bash
gh issue list                                   # open work
gh issue list --milestone "Phase 3 — Bass"      # one phase
gh issue view 10                                # details
gh issue create -t "…" -b "…" -m "Phase 3 — Bass" -l enhancement   # bugs: -l bug, no milestone
gh issue comment 10 -b "…"                      # progress notes, decisions, blockers
```

- Start work on an issue: move its card to **In Progress**:
  ```bash
  ITEM=$(gh project item-add 1 --owner ogkatzu --url https://github.com/ogkatzu/junglist-machine/issues/10 --format json --jq .id)
  gh project item-edit --id "$ITEM" --project-id PVT_kwHOCQtmz84BwPoS \
    --field-id PVTSSF_lAHOCQtmz84BwPoSzhuMs88 --single-select-option-id 2c999314
  ```
  (`item-add` returns the existing card if the issue is already on the board.) Status option ids: Backlog `82cf1c27`, Next `d77a52dc`, In Progress `2c999314`, Done `e0d83123`.
- Found a bug or a follow-up you won't fix now: open an issue instead of leaving a TODO, then put it on the board with `gh project item-add` (as above, option id Backlog). New issues don't join the board on their own.
- In the PR description, write `Closes #N` for each issue it finishes. Merging closes the issue and moves its card to **Done**.

## Workflow

- **Branches:** one per phase or fix, named after the version, e.g. `v0.5-arrange`, `v0.5.1-starter-breaks`. Never commit to `main` directly.
- **Big features:** write a spec in `docs/superpowers/specs/YYYY-MM-DD-<name>-design.md` and a plan in `docs/superpowers/plans/`, get them approved, then build.
- **Commits:** Conventional Commits with a short plain-English subject: `feat(ui): …`, `feat(state): …`, `fix: …`, `docs: …`, `chore: v0.5.1`, `ci: …`.
- **Shipping a version:** bump `version` in `package.json`, add a dated entry to [CHANGELOG.md](CHANGELOG.md) (Keep a Changelog, written for the user, not about code), and update the README status line. The board updates itself from the PR (see Board).
- **PRs** go to `main`. The user does the listen test and merges; don't merge yourself.
- **Deploy:** every merge to `main` runs `.github/workflows/deploy.yml` (lint, test, build, then deploy to GitHub Pages at https://ogkatzu.github.io/junglist-machine/). PRs run the same checks without deploying. Keep `vite.config.ts`'s `base` reading `BASE_PATH`.

## Don't

- Don't add a backend, accounts, analytics or network calls. Everything runs in the browser.
- Don't ship anything from `design/refs/` or `design/renders/` (gitignored, reference only).
- Don't commit `dist/`, `.remember/`, `.superpowers/` or `.claude/settings.local.json`.
- Don't add dependencies for something a small function can do.
