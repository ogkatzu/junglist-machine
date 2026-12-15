# Changelog

What each version of Junglist Machine added. Newest first. Each phase on the [board](BOARD.md) ships as a minor version.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [Semantic Versioning](https://semver.org/) (0.x while the app is taking shape).

## [Unreleased]

## [0.3.0] - 2026-12-15 — Rolls & Groove Presets

### Added
- Rolls: any step can repeat its hit ×2, ×3 or ×4 inside the step, for quick snare buzzes and fills. ROLL key in the SLICE panel; a rolling step shows its ×N on the step key. Each repeat is a little quieter.
- Groove presets: eight starting grooves built from your break's own kicks, snares, ghosts, hats and crashes — AMEN, 2-STEP, HALF, THINK, CHOP, GHOST, SPARSE, FILL. Picking one writes the current pattern.
- Steady random: press the lit groove again for a fresh take. Kicks, snares and crashes stay where the groove puts them; which slices play, the ghost notes and an occasional roll change.
- Every groove and every fresh take is one undo step.
- DRUM keys (KICK, SNARE, HAT, GHOST, CRASH) under the waveform: pick a slice to see which drum it's heard as, and press a key to correct it. The grooves use your choice; a groove you haven't edited is laid again at once.
- Each slice shows its drum as a small mark under the waveform, and the read line names it (SLICE 03 / 16 · SNARE).

### Changed
- The SLICE panel's keys sit in two columns to make room for ROLL.
- Better drum guessing: each hit is judged against the rest of the break by what jumps when it starts (bass, body, top), so a cymbal ringing through the break no longer turns every hit into a snare. Where the hit falls in the beat settles close calls.

### Fixed
- A groove no longer plays the kick's slice for its snares when the break's drums were guessed badly.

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

[Unreleased]: https://github.com/ogkatzu/junglist-machine/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ogkatzu/junglist-machine/releases/tag/v0.1.0
