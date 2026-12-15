# Changelog

What each version of Junglist Machine added. Newest first. Each phase on the [board](BOARD.md) ships as a minor version.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [Semantic Versioning](https://semver.org/) (0.x while the app is taking shape).

## [Unreleased]

## [0.2.0] - 2026-12-15 — Chop & Groove

### Added
- Load a drum break by dropping a file on the cartridge slot. Files that aren't audio, are longer than 30 seconds or are too short get a plain message.
- Waveform view of the break with automatic chopping into 8, 16 or 32 equal slices, or by detected hits.
- Each slice is tagged as kick, snare, hat, crash or ghost note from its sound.
- Drag slice markers to adjust them; click a slice to hear it.
- Set the break's length in bars so it fits the song tempo.
- Per-slice pitch, volume, length and backwards controls.
- Step grid of 16 steps per bar, with grooves of 1, 2 or 4 bars. Each step plays a slice, with choke (a new hit cuts the last one) and swing.
- VARY button: a random variation of the groove that keeps the main kicks and snares.
- Three patterns, A, B and C.
- Undo and redo for every edit.
- The 90s drum-machine panel look: brushed purple chassis, LED readouts, silkscreen labels.
- Keyboard: Space, Cmd/Ctrl+Z, arrows, Delete, M.

### Changed
- With a break loaded, START plays the groove instead of the metronome click.

## [0.1.0] - 2026-12-14 — Foundation

### Added
- Project setup: Vite, React, TypeScript, Tone.js, Vitest.
- The song data model.
- Audio engine with play, stop and tempo (Space starts and stops).
- Metronome click at 170 BPM.

[Unreleased]: https://github.com/ogkatzu/junglist-machine/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ogkatzu/junglist-machine/releases/tag/v0.1.0
