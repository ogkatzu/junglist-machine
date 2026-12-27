# Bass library (v0.9) — design

Issue #31, Phase 3 — Bass. Planned 2026-12-21 and 2026-12-27 with the owner. Mockup: `.superpowers/brainstorm/88943-1798130501/content/sound-library.html`, option **A · LIST SCREEN** (chosen 2026-12-27). Builds on v0.8 Bass (`2026-12-18-bass-v0.8-design.md`, PR #30).

## Why

v0.8 shipped one bass, 808 SUB. The synth reese sounded wrong, so the owner wants reese, dread and other basses from **samples**: their own one-shots, played from the note screen the way an old sampler plays them (a higher note plays the sample faster and shorter). They tried it in a throwaway sample lab (`.superpowers/samplelab/index.html`) with 13 Blu Mar Ten one-shots and liked it. Their settings for all 13 are in `samples-inbox/bass/blu_mar_ten_jungle_sample_pack/setting.txt` (gitignored).

They chose a **library**: samples are loaded once into the browser and are there for every song, each tuned once and remembering its own sound settings.

## Goals

- The SOUND panel on the BASS screen becomes a **list** of sounds: 808 SUB first, then the loaded samples by name. LOAD adds one or many files. REMOVE takes a sample off the list.
- The list lives in the browser (IndexedDB) and is shared by every song.
- **TUNE** per sample, exactly like the lab: the sample plays as an A **together with** a reference hum on A; NOTE LOWER / HIGHER and FINE − / + move it until the two are the same note. The home note is stored with the sample and holds in every song. A new sample starts from an automatic pitch guess.
- Per-sound faders **GRIT, FILTER, TAIL, GLIDE** and a **ONCE / LOOP** pair under LONG NOTES.
- Notes play the sample at `rate = 2^((note − home − fine/100) / 12)`. SLIDE bends the sounding sample's speed without a new hit. One note at a time; a new note cuts the last.
- Live playback and WAV export sound the same (one shared voice, as in v0.8).
- A `.jungle` project file carries the bass sample its song uses.
- Old saves and `.jungle` files (v0.8: only 808 SUB) keep loading and sound the same.

## Non-goals

- Bundled samples. The app ships only 808 SUB.
- Pitch detection beyond the starting guess.
- Sample editing (trim, start point, reverse, loop points).
- Several bass sounds in one song, or per-note sounds.
- Dropping files or folders onto the list (LOAD's file picker only).

## Anti-goals (would make it a failure even if it works)

- **Any of the owner's samples in the repo, the build, the Pages site, tests or fixtures.** The pack's license does not allow redistribution. Tests use generated signals (`src/test/fakeAudio.ts`, `src/audio/analysis/testSignals.ts`).
- Anything that only works with those samples.
- Old projects losing their bass sound, or sounding different (808 SUB must sound exactly as in v0.8).
- Losing saved projects when the database is upgraded, or losing library samples when a project is deleted.
- Jargon on the panel: no "root", "pitch shift", "sample rate", "ADSR", "cents".

## Constraints

- Follow AGENTS.md: model is pure, every song edit is a `SongAction`, audio stays behind `AudioEngine`, everything from disk goes through `sanitize`, assets via `BASE_URL`.
- DESIGN.md is binding: the mockup's look (black list screen in a bezel, sand / dark / cobalt keys with lamps, DSEG7 fader readouts, silkscreen strips).
- Every new control gets a help entry in `src/ui/help/content.ts` and a `data-help` tag (coverage test).
- React StrictMode: anything that starts audio (TUNE, decoding) must be safe to run twice.

## Approaches (how it gets built)

1. **A library store next to projects, plus the shared bass voice** — *chosen.* A new IndexedDB store holds one record per sample (name, home note, fine, last fader values); the audio bytes go in the existing `audio` store under the same SHA-256 id breaks use. Songs refer to a sample by that id. Playback extends `bassVoice.ts` so live and export share it.
2. Tone.js `Sampler` / `Player` — rejected: no way to bend a sounding note's speed for SLIDE, and export would need a second path that can drift from live.
3. One sample stored inside each song — rejected by the owner (the library is the point: load once, tune once).

## The design

### What the owner sees (mockup option A)

The BASS screen's top row becomes three panels: **SOUND** (list), **BASS VOICE** (faders), **TUNE**. The **KEY** readout ("A MINOR / EVERY NOTE FITS THIS KEY") moves to the right end of the tempo row on the BASS screen, after LINE. Everything below (tempo row, LINE, note screen, SELECTED NOTE) is unchanged.

**SOUND panel**
- A black list screen in a bezel, about 8 lines visible, scrolling when longer. Header line: `14 SOUNDS` left, `HOME · LONG NOTES` right.
- One line per sound: number (01, 02 … in list order), name, home note (e.g. `G#1`, `—` for 808 SUB), `ONCE` / `LOOP` (blank for 808 SUB).
- The song's sound is the highlighted line (cobalt, with a small red mark). Clicking a line makes it the song's sound. UP / DOWN keys under the list move to the previous / next sound. There is one highlight: what is lit is what the song plays. Clicking the line that is already lit changes nothing (RESET is the way back to starting settings). UP / DOWN stop at the ends of the list.
- Order: 808 SUB always first, then samples A–Z by name.
- Keys under the list: **UP**, **DOWN**, **LOAD**, **REMOVE**.
- **LOAD** opens the file picker with several files allowed (`multiple`, `accept="audio/*"`). A whole folder = select all its files in the picker. Each file becomes a sample.
  - Name: the file name without extension and without a trailing key tag (` - 4A`, ` - 10B`), upper-cased, at most 24 characters. "Dred Bass - 4A.wav" → `DRED BASS`.
  - A file already in the list (same bytes, same id) is skipped.
  - A file that can't be decoded, or is longer than 20 seconds (*my call*: not a bass one-shot; keeps project files small), is skipped. After loading, a short line in the list header says what happened, e.g. `2 FILES SKIPPED: NOT A SOUND OR TOO LONG`.
  - The last loaded sample becomes the song's sound (*my call*: you hear what you just loaded).
- **REMOVE** takes the highlighted sample off the list after a second press (the key's label reads `SURE?` until pressed again or anything else is pressed, like DELETE in PROJECTS). Dark and inactive on 808 SUB. Removing a sample is not a song edit and is not undoable.

**BASS VOICE panel** — strip reads `BASS VOICE · <SOUND NAME>`.
- Four faders with DSEG7 readouts 0–100 and end words: **GRIT** CLEAN · DIRTY, **FILTER** DARK · BRIGHT, **TAIL** SHORT · LONG, **GLIDE** QUICK · SLOW.
- Side keys: **HEAR** (go), **RESET** (dark), and under a small `LONG NOTES` label the pair **ONCE** / **LOOP** (lamp + cobalt when lit, one always lit).
- With 808 SUB: FILTER and ONCE / LOOP go dark and do nothing (the 808 is a synth: it holds as long as the note, and its sound stays exactly v0.8's).

**TUNE panel**
- A black screen: `HOME NOTE`, the note big in LED red (Michroma, e.g. `G#1`), `FINE −20` below it, and the hint `PRESS TUNE. MOVE IT UNTIL THE TWO SOUNDS ARE THE SAME NOTE.`
- Keys: **TUNE** (with lamp; press to start, press again to stop), under `NOTE` **LOWER** / **HIGHER** (one semitone), under `FINE` **−** / **+** (10 cents a press, −50 to +50).
- With 808 SUB: the screen says `808 SUB IS ALWAYS IN TUNE.` and the keys go dark.

### How TUNE sounds (owner's choice: together, as in the lab)

TUNE plays, until stopped: two sine hums on A1 (55 Hz, gain 0.25) and A2 (110 Hz, gain 0.08), and the sample looped (with the LOOP rule below, whatever its ONCE / LOOP setting) at the rate that makes it an A1, through the sound's own FILTER and GRIT. LOWER / HIGHER / − / + retune the playing sample at once (10 ms settle). TUNE stops when: TUNE is pressed again, START is pressed, another sound is picked, or the BASS screen is left. Pressing TUNE while the song plays stops the song first (as in the lab).

Home note range: MIDI 21–60 (A0–C4); LOWER / HIGHER stop at the ends.

### Automatic starting guess

When a sample is loaded, guess its pitch once: autocorrelation over the mono mix of a steady stretch (skip the first 10%, take up to 0.5 s), searching 25–200 Hz, rounded to the nearest semitone, fine 0. With no clear result, A1 (MIDI 33). A pure function in `src/audio/analysis/`, tested with generated sines and saw waves (the owner's samples are never used in tests). The guess is a starting point only; the owner tunes by ear.

### Playback (the sampler voice)

Same `BassVoice` interface (`play`, `stopAll`, `update`, `disconnect`), same planner events (`BassEvent`), so `engine.ts` and `render.ts` keep one path for live and export.

Signal chain for a sample, matching the lab (the owner's settings were made with it):

```
per note: AudioBufferSourceNode (rate) ─ note gain (attack, TAIL) ─┐
                                                                    filter (low-pass, FILTER, Q 0.7) ─ drive (GRIT) ─ saturation curve ─ make-up ─ lane level ─ out
```

808 SUB keeps its v0.8 chain exactly (no filter).

- **Rate**: `2^((midi − home − fine/100) / 12)`.
- **New note** (no slide, or nothing sounding): the previous note fades out over 3 ms (as v0.8's dip) and its source stops; a new source starts at the note time from the beginning of the sample, 3 ms attack. At note end the gain falls to 0 over TAIL, then the source stops.
- **ONCE**: the source plays once. A note longer than the sample goes quiet when the sample runs out.
- **LOOP**: the source loops one region in the middle of the sample: from 45% of its length, `min(0.5 s, 50% of length)` long (from the owner's lab settings for both LOOP samples: 0.45–0.5 in, 0.5 s long). To avoid a click at the seam, the loop is played from a copy of the buffer prepared once per sample, in which the last 20 ms before the loop end are cross-faded with the 20 ms before the loop start. A pure function on `Float32Array`s, tested.
- **SLIDE** (event has `slideFrom` and the previous note is still sounding): no new source. The sounding source's `playbackRate` bends exponentially from its rate to the new rate over GLIDE; the gain stays up and the note's end and TAIL move to the new note's end. "Still sounding" for ONCE also needs the sample not to have run out; the voice tracks where the source should be (time × rate, bends approximated as linear). If it has run out, the note starts fresh.
- **update()** applies fader, ONCE / LOOP, home note and lane level changes smoothly from `at` (10 ms settle), without cutting a held note. A change of ONCE / LOOP takes effect from the next note.
- A sound change (another sample, or 808 ↔ sample) builds a new voice after fading the old one, as v0.8's `retireBass` does today.

### Fader values and their sound

All stored 0..1 in the song (like v0.8). Mappings:

| Fader | 0..1 maps to | Notes |
|---|---|---|
| GRIT | drive 0–8 (unchanged `gritDrive`) | the lab's GRIT used the same 0–8 scale; the owner used 0–4 |
| FILTER | low-pass 80 Hz × 100^v (80–8000 Hz) | samples only; owner's range ~1000–5500 Hz ≈ 0.55–0.92 |
| TAIL | 0.01–0.6 s (unchanged `tailSeconds`) | |
| GLIDE | **0.02–0.40 s** (was 0.02–0.25) | widened: the owner's subs settled near 0.3 s |

**Starting settings** (what a newly loaded sample begins with, and what RESET returns it to): GRIT 0.12 (lab 1.0), FILTER 0.90 (≈ 5000 Hz), TAIL 0.66 (≈ 0.4 s), GLIDE 0.74 (≈ 0.3 s), ONCE. *My call*, from the owner's settings: most subs landed at TAIL ≈ 0.4 s, GLIDE ≈ 0.3 s, and 11 of 13 samples on ONCE. Every sample starts the same; there is no per-sample analysis.

**808 SUB starting settings**: GRIT 0.31, TAIL 0.41, GLIDE **0.26** (= 0.12 s on the new GLIDE range, the same sound as v0.8's 0.43), FILTER stored as 1 and unused, ONCE stored and unused.

### Where values live

- **The song** keeps its sound and that sound's fader values: `bass.sound = { id, grit, filter, tail, glide, loop }`. Opening an old song plays it with the values it was saved with.
- **The library** keeps, per sample: name, home note, fine, and **where you last left its faders** (`last`). Whenever the song's sound values change while it uses a sample in the list (a fader commit, ONCE / LOOP, RESET, undo / redo), the App writes them to that sample's `last` (*my call*: a new song, or switching to the sample in another song, starts from where you left it).
- **Picking** a sound in a song sets the song's sound and copies in the sample's `last` values (808 SUB: its starting settings, as v0.8's preset key did). The App reads `last` from the library and puts the values in the action, so the reducer stays pure.
- **RESET** puts the starting settings back (for the sound that is lit) and is an ordinary song edit.
- The home note and fine are **only** in the library (owner: "holds in every song"). TUNE changes are not song edits and are not undoable.
- Picking a sound, fader moves, ONCE / LOOP and RESET are song edits (undoable, autosaved).

### A missing sample

A song may refer to a sample that isn't in the list (removed, or the song came from elsewhere without it). The song **keeps the id**; while the sample is missing it plays and shows **808 SUB** with 808 SUB's starting settings, and the list header says `THIS SONG'S SAMPLE IS GONE: PLAYING 808 SUB`. Loading the same file again (same bytes, same id) brings it back. Any SOUND or fader edit while it is missing turns the song into an ordinary 808 SUB song (the missing id is dropped). This avoids changing songs behind the owner's back (e.g. while the library is still loading). Until the library has been read from storage, the song is treated as missing nothing: no header line, and playback waits for the read like it waits for decoding.

### Song model and sanitize

```ts
export const SUB_808 = '808-sub'
export interface BassSound {
  /** '808-sub', or a sample's id: the SHA-256 of its file, 64 lowercase hex characters */
  id: string
  grit: number; filter: number; tail: number; glide: number  // 0..1
  /** LONG NOTES: false = ONCE, true = LOOP (ignored by 808 SUB) */
  loop: boolean
}
```

`preset` and `BassSoundId` go away; `BASS_SOUNDS` / `BASS_SOUND_IDS` in `bassPresets.ts` give way to 808 SUB's and samples' starting settings. `SongAction` changes: `bassSound` takes `{ id, values }` (values from the library or the starting settings); `setBassSound` patches `grit | filter | tail | glide | loop`; new `resetBassSound`.

`sanitize.ts`:
- `id`: `'808-sub'` or `/^[0-9a-f]{64}$/`; anything else → `'808-sub'`.
- Faders: 0..1 as today; `loop` must be `true` to count.
- **v0.8 shape** (has `preset`, no `id`): id `'808-sub'`, GRIT and TAIL kept, **GLIDE converted** to keep the same seconds: `new = (0.23 × old) / 0.38` (rounded to 0.01), FILTER 1, ONCE. Old-save test: a v0.8 song with `preset: '808-sub', glide: 0.43` loads as `id: '808-sub', glide: 0.26`, and plays the same GLIDE time (±10 ms).
- The first v0.8 build's reese presets with MIX / TONE (already handled) still fall back to 808 SUB.

### Storage

`idb.ts`, database `junglist-machine`, **version 2**:
- `onupgradeneeded` creates each store only if it is missing (`projects`, `audio`, `meta`, new **`bassSounds`** with `keyPath: 'id'`), so a version 1 database keeps all its projects and audio. Test with `fake-indexeddb`: make a v1 database with a project and a break, open it with the new code, the project and audio are still there and `bassSounds` exists.
- Library record (`StoredBassSound`): `{ id, name, home, fine, last: { grit, filter, tail, glide, loop }, addedAt }`; the bytes and MIME type go in `audio` under the same `id` (`putAudio` as for breaks).
- Library records read back go through a sanitize function (bad records dropped, values clamped).
- `ProjectStore` gains `listBassSounds()`, `putBassSound(record)`, `removeBassSound(id)` (deletes the record and its audio unless a project's break uses the same bytes); `memoryStore` too.
- `unusedAudio(audioIds, projects, libraryIds)`: audio used by the library is never cleaned up when a project is deleted.

### Engine

The `AudioEngine` interface gets what the voice needs without the UI touching Tone:
- the decoded buffer for a sample id, and its home note + fine (e.g. `setBassSample(id, buffer, home, fine)` / `dropBassSample(id)`; exact shape left to the builder);
- `tune(id | null)` to start / stop TUNE, and a way to retune while it plays.
- The engine decodes (`decode` exists). Decode the song's sample when the song opens and a sample when it is picked or loaded; HEAR, START and export wait for it. Library metadata (names, home notes) is read without decoding every sample.
- Export (`render.ts`) builds the same voice in the `OfflineAudioContext` with the same decoded buffer (an `AudioBuffer` works in any context).

### Project file (.jungle)

- `encodeProject` adds, when the song's sound is a sample in the library: `bassSample: { name, home, fine, type, base64 }`. Format version stays 1 (the field is optional; older builds ignore it).
- `decodeProject` reads it when present: the id is worked out again from the bytes (as for breaks) and written into `song.bass.sound.id`. On import, the sample is added to the library if it isn't there (with the file's name, home, fine, and the song's values as `last`); if it is already there, this computer's tuning is kept (*my call*: the owner's tuning here wins).
- Damaged `bassSample` data: the project still opens, falling back to the missing-sample rule.
- Note for the owner (not in the app): a `.jungle` of a song that uses a pack sample contains that sample; don't share it publicly.

### Help

New or changed entries (each with `data-help`): `bass-sound` (the list: picking, order), `bass-load`, `bass-remove`, `bass-updown`, `bass-filter`, `bass-longnotes` (ONCE / LOOP), `bass-tune`, `bass-note` (LOWER / HIGHER), `bass-fine`, plus `bass-key` moving to the tempo row and `bass-reset` / `bass-grit` / `bass-tail` / `bass-glide` / `bass-hear` text updated for samples. Plain words, e.g. TUNE: "Plays the sample as an A together with a hum on A. Press LOWER or HIGHER until they sound like one note, then FINE to get them perfectly together." The HOW TO step 4 mentions loading your own bass sounds.

### Shipping

Version **0.9.0**: `package.json`, a CHANGELOG entry written for the owner, README status line. PR closes #31.

## Left to the builder

- Exact engine API names and where decoded buffers are cached.
- How the voice estimates the playback position of a bent ONCE note.
- List scrolling details (keep the lit line in view; mouse wheel scrolls), and keyboard focus on the list.
- Exact text of the skipped-files and missing-sample header lines, within the plain-words rule.
- The autocorrelation details, within the stated range and fallback.
- Layout pixel values, matched to the mockup and the current panel CSS, checked by screenshot against the mockup.

## Calls I made (for the owner to check)

1. FILTER, ONCE / LOOP and TUNE go dark on 808 SUB; its sound stays exactly v0.8's.
2. GLIDE's range widens to 0.40 s; old songs are converted so they sound the same.
3. Starting settings for every new sample: GRIT 0.12, FILTER ≈ 5000 Hz, TAIL ≈ 0.4 s, GLIDE ≈ 0.3 s, ONCE.
4. A new song (or switching to a sample) starts from where you last left that sample's faders.
5. The loop region is fixed (45% in, up to 0.5 s) with a smoothed seam; no loop faders.
6. Files over 20 s are skipped; the last loaded sample becomes the song's sound.
7. A missing sample plays as 808 SUB without changing the song, and comes back if the same file is loaded again.
8. Importing a `.jungle` keeps this computer's tuning for a sample already in the list.
9. REMOVE needs a second press (SURE?), like DELETE in PROJECTS.
