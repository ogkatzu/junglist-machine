# Changelog

What each version of Junglist Machine added. Newest first. Each phase on the [board](https://github.com/users/ogkatzu/projects/1) ships as a minor version.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [Semantic Versioning](https://semver.org/) (0.x while the app is taking shape).

## [Unreleased]

## [0.9.0] - 2026-12-27 — Bass library

### Added
- On the BASS screen, SOUND is now a list: 808 SUB, plus your own bass sounds. Press **LOAD** and pick a file, or many at once (to load a whole folder, select all its files). Your sounds stay in the browser and are there in every song.
- **REMOVE** takes a sound out of the list. Press it twice to be sure.
- **TUNE**: press it to hear your sample with a hum on A, then move it with NOTE LOWER and HIGHER and with FINE until the two match. You do this once for each sound, and it is kept in every song. There is an automatic first guess to start from.
- Each sound has its own faders: GRIT, FILTER (new, DARK to BRIGHT), TAIL and GLIDE, plus LONG NOTES ONCE or LOOP for how a held note plays the sample.
- SLIDE bends your sample, the same as it bends 808 SUB.
- The WAV you export sounds the same as playback.
- A `.jungle` project file now carries the bass sample its song uses, so a friend can open it and hear the same bass. Don't share files that hold samples you aren't allowed to pass on.

### Changed
- GLIDE reaches slower slides than before. Old songs sound the same.
- On the BASS screen the KEY readout moved up to the tempo row.
- If a song's sample is gone, it plays 808 SUB until you load the same file again.
- Old saves and project files open and sound the same as before.

## [0.8.0] - 2026-12-18 — Bass

### Added
- The **BASS** key at the top now works. It opens the BASS screen, where you write a bassline under your break.
- SOUND: 808 SUB, a deep 808-style sub with some grit so it's heard on small speakers too. More sounds come later with your own bass samples.
- BASS VOICE: three faders, GRIT (CLEAN to DIRTY), TAIL (SHORT to LONG) and GLIDE (QUICK to SLOW), plus HEAR and RESET.
- LINE: ROLLER, HALF, OFFBEAT and DRIFT each write a whole bassline in one press. Press UNDO to take it back.
- The note screen: one row for each note in the key (A minor for now), with HOME on both A rows, and one column per step. Click to add a note, drag its end to hold it longer, click it again to remove it. Only notes in the key are on the screen, so none can sound wrong.
- SLIDE: the picked note bends in from the note before it. GLIDE sets how slowly.
- The bass has its own patterns A, B and C and its own 1, 2 or 4 BARS, apart from the drums.
- ARRANGE: each line of bars has a BASS row under the drums. Paint bass patterns on it the same way you paint the drums.
- ARRANGE: BREAK and BASS each get MUTE, SOLO and a VOLUME fader. They work while playing and in the WAV.
- START plays the bass even with no break loaded, and EXPORT renders a song that only has bass.
- HELP: a BASS step in the guide and an entry for every new control.

### Changed
- Old projects and `.jungle` files open with an empty bass row and both lanes at the same volume.
- The drums play a little quieter than before (at the lane's 80% volume), to make room for the bass.

## [0.7.1] - 2026-12-18 — Tidier panel

### Changed
- HELP and the JM-01 badge now line up with the stage keys at the top, and the project name sits centred in its key.
- The break cartridge sits whole and centred in its slot.
- CHOP INTO and DRUM line up with their keys, and the DRUM keys no longer spill past the window's edge.
- In BARS, VARY and UNDO / REDO sit level with the bar keys.
- The fader caps stay below their number readouts, even at the top.
- BACKWARDS, ROLL, HEAR and RESET line up with each other.
- The corner screws have room around them.

## [0.7.0] - 2026-12-17 — Help

### Added
- HELP key in the header, beside the JM-01 badge, and the **?** key: a HELP plate over the machine.
- GUIDE: five short steps from nothing to a WAV (LOAD, CHOP, GROOVE, ARRANGE, EXPORT).
- CONTROLS: every key, fader, field and strip on the panel, area by area, in plain words, plus the keyboard shortcuts.
- SHOW ME on every guide step and control: HELP steps aside, a red frame blinks around the control on the real panel (switching to ARRANGE or EXPORT if that's where it lives), and a strip at the bottom repeats what it does, with BACK TO HELP and OK.
- HELP reopens where you left it.
- A check in the test suite that fails when a control on the panel has no help entry, so the help can't fall behind as the machine grows.

## [0.6.0] - 2026-12-17 — Export

### Added
- EXPORT key in the header: a "tape recorder" screen that renders a WAV (44.1 kHz, 16-bit, stereo) faster than real time and downloads it.
- What gets rendered: the loop when LOOP is on, otherwise bar 1 to the last painted bar, otherwise the current pattern. Three lamps and an LED readout (bars and length) say which, and a strip shows the bars going onto tape.
- The file sounds like START: same slices, pitch, reverse, length, swing, rolls and cut-offs, with the last hit allowed to ring out (up to 2 seconds). It's scaled so the loudest moment sits just under full volume.
- A FILE NAME field starts with the project name; a meter fills while rendering; LAST EXPORT notes the file you made.
- EXPORT FILE in PROJECTS now asks for a file name too, starting from the project name.

## [0.5.1] - 2026-12-17 — Starter breaks

### Added
- Two Amen breaks ship with the app. While no break is loaded, the empty screen offers **AMEN 165** and **AMEN 170** under CHOOSE A FILE; a press loads one like a dropped file.

## [0.5.0] - 2026-12-17 — Arrange

### Added
- ARRANGE key in the header: the step grid swaps for the arrangement, 128 bars in 4 rows of 32. CHOP+GROOVE swaps back.
- Paint bars with the lit pattern: press a bar to place a whole pattern there (A1 A2 for a 2-bar A), or drag to paint along. Press or drag over the same pattern to clear.
- Section labels above the bars: press to cycle INTRO, DROP, BREAKDOWN, OUTRO, none.
- Loop bracket: drag along the thin row above the bars to set a range; the LOOP key turns it on and off.
- With ARRANGE lit, START plays the song from bar 1 (or the loop start) and stops after the last painted bar. A lamp lights the bar that is playing.
- The arrangement saves, undoes and travels in `.jungle` files like everything else.

## [0.4.0] - 2026-12-17 — Save

### Added
- Your work saves itself in this browser about a second after each change. A readout beside the project name says SAVED, SAVING or NOT SAVED.
- The app reopens your last project on start, with its break, slices, drums, patterns, tempo and swing.
- The project name in the header is a key that opens PROJECTS: open, NEW, RENAME, DUPLICATE, DELETE (asks SURE? first), EXPORT FILE and IMPORT FILE.
- `.jungle` project files: one file holding the song and the original break, to keep a copy or open it on another computer.
- When the browser refuses storage (private window, disk full), the app keeps working and says plainly that work isn't being kept.

### Changed
- A break is now known by its file's contents, so the same file is the same break on any computer.
- Songs from storage or a file are checked on the way in; out-of-range values are repaired, and a song that makes no sense is refused.

### Fixed
- M mutes by key position, so it works on any keyboard layout.
- Ejecting while playing restarts the click from beat 1.
- Loading a break while the click plays no longer lets one stray click through.
- RESET on a step from older data no longer adds an empty undo step.

## [0.3.1] - 2026-12-15 — Polish

### Added
- REDO key next to UNDO.
- Keyboard pads: keys 1–8 and Q–I (by position, so any keyboard layout works) hear slices 1–16, and put the slice on the selected step, like clicking it on the waveform.
- CRASH in the drum legend.

### Changed
- UNDO and REDO sit stacked, so the GROOVES keys fit on the panel.
- Drums you set or confirm with a DRUM key stay when you re-chop, on any new slice that starts where yours did.
- SPARSE fresh takes stay bare: no new ghost notes, no rolls.
- The waveform draws its trace once per break instead of on every playhead move.

### Fixed
- STOP and EJECT cut every hit at once, including ones already scheduled.
- Ejecting while playing turns the step light off.
- Loading a break while the click plays starts the groove from beat 1.
- Steps show no REV, pitch or roll tags while no break is loaded.
- A fader released at its old value no longer adds an empty undo step.
- The slice readout never names a slice that no longer exists.
- The load error clears on EJECT, on the next load, and after 8 seconds.
- Two different files with the same name and length keep their own sound.
- An interrupted fader drag lets go instead of sticking.
- A damaged roll value plays as a single hit instead of silencing the step.
- The break name on the cartridge label no longer runs into the BRK-01 badge.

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

[Unreleased]: https://github.com/ogkatzu/junglist-machine/compare/v0.5.1...HEAD
[0.5.1]: https://github.com/ogkatzu/junglist-machine/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/ogkatzu/junglist-machine/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/ogkatzu/junglist-machine/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ogkatzu/junglist-machine/releases/tag/v0.1.0
