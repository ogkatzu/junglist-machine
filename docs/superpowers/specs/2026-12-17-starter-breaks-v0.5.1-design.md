# v0.5.1 Starter breaks — design

Approved in chat on 2026-12-17 ("ship it as 0.5.1").

## Why
A new user shouldn't have to hunt for an Amen before making a sound. Two breaks ship with the app, ready to load in one press.

## What the user sees
- While no break is loaded, the empty waveform screen shows, under CHOOSE A FILE: `or start with:` and two keys, **AMEN 165** and **AMEN 170**.
- A press loads that break exactly like a dropped file: the same chopping, drum guessing, saving, undo and `.jungle` export. The cartridge reads `AMEN 165` / `AMEN 170`.
- EJECT brings the empty screen, and the keys, back.
- If the file can't be fetched (for example, offline on the live site), the screen says `Couldn't load that break. Check your connection and try again.`

## How it's built
- The audio is in `public/breaks/amen-165.wav` and `public/breaks/amen-170.wav`. They are `cw_amen02_165.wav` and `cw_amen04_170.wav` from rhythm-lab.com Amen vol. 1, 2 bars each, about 500 KB each.
- URLs are built from `import.meta.env.BASE_URL`, so the files load on the GitHub Pages site, which is not at the domain root.
- `src/audio/starters.ts` lists the breaks: label, file name, and a URL helper.
- App: fetch, then a `File`, then the existing `loadFile`. The id is the same SHA-256 as if you had dropped the file, so a project using a starter break saves and exports like any other.
- `public/breaks/LICENSE.md` records the source and that the owner cleared both files for free commercial use. The license name or link is to be added by the owner later.

## Non-goals
More starter breaks, or a browser of breaks.

## Approaches
1. Bundle the two cleared files and load them through the normal file path (chosen).
2. Render our own breaks from CC0 hits: no longer needed now that the owner has cleared real Amen files.
3. Fetch from rhythm-lab.com at run time: depends on a third-party site and its CORS rules.
