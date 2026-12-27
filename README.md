# Junglist Machine

A browser workstation for making 90s intelligent drum & bass and jungle, built for people who don't read music. Chop the Amen break, build a groove on a step grid, and arrange it into a tune and export a WAV. Bass, pads, vocal chops and effects come in later phases.

The panel is styled after a 90s hardware drum machine.

## Status

**v0.9.0: Bass library.** Load your own bass sounds with **LOAD** on the BASS screen, tune each one once by ear with **TUNE**, and play it from the note screen next to 808 SUB. Each sound gets its own faders, including a new FILTER.

**v0.7.1: Tidier panel.** Keys, labels, faders and the cartridge line up cleanly across the panel.

**v0.7.0: Help.** Press **HELP** at the top (or **?**) for a five-step guide and an explanation of every control; **SHOW ME** points at the real key on the panel.

**v0.6.0: Export.** You can load a break, slice it, check or correct which drum each slice is (DRUM keys), start from one of eight groove presets, program and roll steps by hand, and arrange patterns A, B and C into a whole tune, and export it as a WAV. Your work saves itself, and the app reopens your last project. See [CHANGELOG.md](CHANGELOG.md) for what each version added and the [board](https://github.com/users/ogkatzu/projects/1) for what's next.

## Run it

Needs Node 20.19 or newer.

```bash
npm install
npm run dev        # open http://localhost:5173
```

Drop an audio file of a drum break (WAV, MP3, AIFF; under 30 seconds) onto the cartridge slot, or press **AMEN 165** / **AMEN 170** on the empty screen to start with a built-in break, then press **START**. Click a slice on the waveform to hear it and see which drum it was guessed as; press a **DRUM** key to correct it. Then pick a groove under **GROOVES**.

Press **ARRANGE** at the top to lay out the tune: light a PATTERN key, then press or drag along the bars to paint it in. Press above a bar to label it INTRO, DROP, BREAKDOWN or OUTRO, and drag along the thin row above the bars to set a loop (the **LOOP** key turns it on). With ARRANGE lit, **START** plays the whole song; with CHOP+GROOVE lit it loops the pattern.

Press **EXPORT** at the top to make a WAV of your tune. It renders the loop if LOOP is on, otherwise the arranged song from bar 1, otherwise the current pattern; the lamps and the strip show which. Type a file name and press **RENDER**: the file downloads when the meter is full. To export the whole song, turn the loop off in ARRANGE first.

Your work is saved in this browser as you go. Press the project name at the top to open **PROJECTS**: start a new project, rename, duplicate or delete one, or switch between them. **EXPORT FILE** asks for a name and writes a `.jungle` file with the song and its break inside, to keep a copy or open it on another computer with **IMPORT FILE**. Clearing the browser's site data deletes saved projects, so export the ones you care about.

| Key | Does |
|---|---|
| Space | Start / stop |
| Cmd/Ctrl + Z | Undo (add Shift to redo; or the UNDO / REDO keys) |
| ← / → | Previous / next step |
| Delete | Clear the selected step |
| M | Mute the selected step |
| 1–8, Q–I | Hear slices 1–16 (and put the slice on the selected step) |
| ? | Open or close HELP |

## Develop

```bash
npm test           # Vitest suite
npm run lint       # oxlint
npm run build      # type-check + production build
```

Stack: Vite, React 19, TypeScript, Tone.js, Vitest + Testing Library.

```
src/
  model/    the song as plain JSON: break, slices, patterns
  state/    reducer with undo history
  storage/  saved projects (IndexedDB) and .jungle project files
  audio/    Tone.js engine, break loading, hit detection and drum classification
  ui/panel/ the drum-machine panel components
```

## Project docs

- [Design spec](docs/superpowers/specs/2026-12-14-jungelist-machine-design.md): what the app is and its phases
- [design/DESIGN.md](design/DESIGN.md): the visual rules (binding for all UI work)
- [PRODUCT.md](PRODUCT.md): who it's for and the tone
- [Board](https://github.com/users/ogkatzu/projects/1): the Kanban board (GitHub Issues + Projects)
- [docs/superpowers/plans/](docs/superpowers/plans/): implementation plans, one per phase
- [Rolls & groove presets spec](docs/superpowers/specs/2026-12-15-rolls-groove-presets-design.md): v0.3.0, including drum guessing and the DRUM keys
- [v0.3.1 polish spec](docs/superpowers/specs/2026-12-15-polish-v0.3.1-design.md): the fixes, REDO, keyboard pads and the design pass
- [v0.4 save spec](docs/superpowers/specs/2026-12-17-save-v0.4-design.md): autosave, the PROJECTS panel and `.jungle` files
- [v0.5 arrange spec](docs/superpowers/specs/2026-12-17-arrange-v0.5-design.md): the ARRANGE view, sections and the loop
- [v0.6 export spec](docs/superpowers/specs/2026-12-17-export-v0.6-design.md): rendering a WAV
- [v0.7 help spec](docs/superpowers/specs/2026-12-17-help-v0.7-design.md): HELP, SHOW ME and the help-coverage rule
- [v0.8 bass spec](docs/superpowers/specs/2026-12-18-bass-v0.8-design.md): the BASS screen, the bass row and lane MUTE / SOLO / VOLUME
- [v0.9 bass library spec](docs/superpowers/specs/2026-12-27-bass-library-v0.9-design.md): loading, tuning and playing your own bass sounds

Every control on the panel has a help entry in `src/ui/help/content.ts` and a matching `data-help` tag; `src/ui/help/coverage.test.tsx` fails when one is missing. Add the entry in the same change as the control.

When a phase lands on `main`, bump `version` in `package.json` and add its entry to `CHANGELOG.md`.
