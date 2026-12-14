# Jungelist Machine — Design Spec

*Date: 2026-12-14 · Status: draft, awaiting approval*

## 1. Intent

A music-making app dedicated to one thing: **90s intelligent drum & bass and jungle** — the LTJ Bukem / Good Looking Records vibe: rolling chopped breaks, deep warm bass, lush pads, chill and fun.

**Why:** The owner loves this music but isn't a musician. General-purpose DAWs (Ableton, FL, Logic) were too complex to learn and led to giving up. This app removes everything that isn't needed for this genre, and makes the genre-defining moves (chopping the Amen, a rolling sub, dreamy minor-7th pads) one or two clicks away — while still leaving room to be creative.

**Success:** On a free evening, the owner opens the app, chops the Amen, builds a groove, adds bass and pads, maybe vocal chops and effects, arranges a track, and **exports a finished song file** — without a tutorial and without giving up.

## 2. Goals, non-goals, anti-goals

**Goals**
- Complete track in one sitting: break → groove → bass → pads → vocal chops → FX → arrangement → export.
- Genre-tuned defaults: 170 BPM, 16th-note grid, minor keys, presets that already sound like the genre.
- "Can't sound wrong" note entry: everything melodic is locked to the song's key.
- Start easy (vibe presets), grow into detail (editable grids) — never forced into detail.
- Built step by step, with something playable at the end of every phase.

**Non-goals (for now)**
- General-purpose DAW features: unlimited tracks, plugin hosting (VST/AU), audio recording from mic, MIDI hardware, mixing consoles with sends/buses beyond what's listed here.
- Multitrack stem export, mastering suite.
- Mobile, collaboration, cloud accounts.
- Bundling copyrighted samples (see Constraints).

**Anti-goals (failure even if it "works")**
- Becoming complicated: deep menus, jargon, settings needed before first sound. If a feature needs a manual, it's designed wrong.
- Defaults that sound generic or bad. Presets must sound like 90s intelligent DnB out of the box.
- Timing drift / sloppy playback — breaks must be tight.

## 3. Constraints

- **Platform:** desktop browser app, Chrome on macOS as the primary target. TypeScript.
- **Samples:** the Amen break (and any other breaks/vocals) is **user-supplied** — loaded from the user's own files. Nothing copyrighted is bundled. The app ships with no audio content of its own except synthesized sounds.
- **Local-first:** works offline, no backend, no accounts. Projects are stored in the browser and can be exported/imported as a file.
- **Beginner in skill, expert in taste:** UI language stays plain ("Chop", "Groove", "Vibe"), but sound quality must satisfy someone who listens to a lot of this music.

## 4. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **1. Browser app** (TypeScript + Web Audio via Tone.js) | Fastest to build and iterate; instant feedback; built-in synths/effects/offline rendering. Slight latency, not for huge projects. | **Chosen** — speed of iteration matters most for a long, step-by-step project; the genre's needs (4–5 lanes) fit easily. |
| 2. Native desktop (C++/JUCE) | Best performance, could become a plugin. Much slower to build and change. | Rejected — wrong trade for incremental, exploratory development. |
| 3. Desktop shell from day one (Tauri/Electron) | Same as 1 plus packaging overhead before there's anything to package. | Deferred — can wrap the browser app later if wanted. |

## 5. The experience

### 5.1 Session flow

```
Load break → Chop → Groove → Bass → Pads → Vocal chops → FX → Timeline → Export
```

The app is organized around these stages, but none are mandatory or locked in order — you can jump anywhere. Pressing **Space** always plays/stops.

### 5.2 Global song settings
- **Tempo:** default 170 BPM (range 150–185).
- **Key & scale:** default A minor (all 12 keys; scales: natural minor, dorian, major). Drives bass, pads and vocal-chop pitch snapping.
- **Swing:** 0–30%, default subtle.

### 5.3 Break chopper (also used for vocal chops)
- Load an audio file (WAV/MP3/AIFF) by drag-and-drop or file picker.
- **Auto-chop:** into 8, 16 or 32 equal slices, or **by hits** (transient detection). Slice markers can be dragged to adjust.
- Each slice is shown on the waveform with a number/colour and can be auditioned by click or keyboard.
- **Fit to tempo:** the app detects/asks the break's length in bars (Amen = 4 bars) and computes its original tempo, so slices line up with the song grid.
- **Per-slice settings:** pitch (semitones), reverse, volume, length (gate/decay).
- **Pitch character:** pitching a slice changes speed too (classic sampler behaviour, the jungle sound). Time-stretching is not needed: slices are retriggered on the grid, which is how jungle was made.

### 5.4 Groove (break sequencer)
- A **step grid**: 16 steps per bar, patterns of 1, 2 or 4 bars.
- Each step can hold one slice. Default pattern on load = the original break playing in order.
- Per-step tweaks: reverse, pitch, volume, choke (a new hit cuts the previous one — on by default for breaks).
- **Vary button:** generates a jungle-style re-edit of the current pattern (shuffles snares, stutters, ghost-note rolls) — a starting point, fully editable. Undoable.
- Multiple named patterns per song (e.g. "Main", "Fill", "Sparse").

### 5.5 Bass
- One bass instrument with two layered characters: **Sub** (clean sine, the deep weight) and **Reese** (detuned saws through a low-pass filter, the rolling growl). A blend knob between them.
- **Vibe presets** (e.g. "Deep Sub", "Rolling Reese", "Warm Bukem") set the sound.
- **Follow pads:** by default the bass line is generated from the pad progression's chord roots with a genre rhythm (choice of a few rhythm templates). Turn off to write freely.
- **Key-locked note grid:** only in-key notes can be placed; mono (one note at a time) with glide.

### 5.6 Pads
- A lush polyphonic synth: detuned saws/soft waves, slow attack, low-pass filter, chorus, big reverb. Vibe presets set the sound ("Dreamy", "Strings", "Dark Air", "Warm Rhodes-ish").
- **Progression presets:** curated chord progressions in the song key, genre-typical (minor 7ths, 9ths, ii–V movement, two-chord drifts). Picking one writes the chords.
- **Key-locked chord grid:** open the progression to edit — change chords from an in-key palette (shown as chords, not single notes), change lengths, add notes. Hearing a chord on click.

### 5.7 Vocal chops
- Same chopper as 5.3 applied to a user-imported sample.
- Triggered from a step grid like the Groove.
- Per-slice pitch shifts can be limited to in-key intervals (optional). No pitch detection of the source: the user tunes the sample's root once by ear, with a reference tone in the song key. *(Claude's call)*
- Bass and pads lanes also support multiple named patterns/progressions, like the Groove. *(Claude's call)*

### 5.8 Effects
Each lane (Break, Bass, Pads, Vox) has the same small, fixed effect strip, all off by default except where the preset says otherwise:
- **Filter** (low/high-pass with resonance) — the big knob for builds and breakdowns.
- **Grit** — 90s sampler character: bit-depth / sample-rate reduction and soft drive (think Akai S-series / SP-1200 colour).
- **Delay** (tempo-synced) and **Reverb** amounts.
Master: gentle compressor + limiter so exports are loud and safe.

### 5.9 Timeline
- Lanes: Break, Bass, Pads, Vox (one each in v1).
- Each lane holds **clips** that reference a pattern/progression, placed on a bar grid; drag to move, drag edge to repeat/extend.
- Optional **section markers** (Intro / Drop / Breakdown / Outro) for orientation.
- Per-lane mute, solo, volume.
- Loop a region while working.
- **Filter automation** per lane (draw a curve over bars) — the one automation that matters most for this genre. (Phase 6.)

### 5.10 Save & export
- **Autosave** to browser storage continuously; a project list on the start screen.
- **Project file** export/import (one file containing the song data and the user's samples).
- **Export audio:** render the whole song (or loop region) faster than real time to a stereo **WAV** (44.1 kHz, 16-bit). MP3 later.

### 5.11 Undo
Undo/redo for all edits (Cmd+Z / Cmd+Shift+Z).

## 6. Technical shape

- **Stack:** TypeScript, Vite, React for UI, **Tone.js** for audio (transport/scheduling, synths, effects, `Tone.Offline` for export). Raw Web Audio nodes where Tone.js doesn't fit (e.g. custom grit processor via AudioWorklet).
- **Architecture principle:** the song is a plain data model (JSON-serializable: tempo, key, samples, slices, patterns, progressions, clips, mixer). The audio engine *reads* the model and schedules it; the UI *edits* the model. This keeps save/load, undo and offline export simple — export renders the same model through the same engine.
- **Timing:** all sound is scheduled ahead on the audio clock (Tone.js Transport), never triggered from UI timers.
- **Storage:** IndexedDB for projects and sample audio.
- **Testing:** unit tests for the model, slicing, scale/chord logic and pattern generation; audio engine verified by offline rendering in tests where practical.

## 7. Roadmap

Each phase ends with something you can play with.

| Phase | Delivers | You can… |
|---|---|---|
| **0. Foundation** | Project setup, audio engine skeleton, transport (play/stop/tempo), song model, Kanban board | hear a click at 170 BPM |
| **1. Chop & Groove** | Break loading, auto/transient chopping, slice editing, step-grid groove, Vary | chop the Amen and play your own groove loop |
| **2. Timeline, save & export** | Timeline lanes & clips, autosave/projects, WAV export | export your first (drums-only) track |
| **3. Bass** | Sub/Reese synth, presets, key-locked grid | add a rolling bassline |
| **4. Pads & key** | Global key, pad synth, progression presets, chord grid, bass follows pads | make it sound like a full Bukem-style tune |
| **5. Vocal chops** | Chopper reuse for any sample, key snapping | add vocal stabs and atmospheres |
| **6. FX & polish** | Per-lane FX strip, grit, master chain, filter automation | do builds, breakdowns, 90s sampler colour |
| **7. Later** | More breaks workflow (Think, Apache…), MP3 export, more presets, Mac app wrapper, visual polish | — |

## 8. Project management

- **Board:** `BOARD.md` at the project root — columns Backlog / Next / In Progress / Done / Bugs. Updated as work happens; each card links to its phase.
- **Specs & plans:** `docs/superpowers/specs/` and `docs/superpowers/plans/` — one implementation plan per phase, written when that phase starts.

## 9. Decided by the owner
- Dedicated DnB/jungle app, not a general DAW; for a non-musician.
- Full flow ending in an exported track: chop Amen → groove → bass → pads → vocal chops → effects → export.
- Bass & pads: vibe presets first, editable in a key-locked grid (option C).
- Browser app (option 1).

## 10. Calls made by Claude (open to change)
- Vocal chops reuse the break chopper; loading your own samples is core.
- Export is one stereo WAV; stems/MP3 deferred.
- Samples are user-supplied, nothing bundled.
- Genre defaults: 170 BPM, A minor, 16-step grid, choke on breaks.
- Pitch-changes-speed slice behaviour; no time-stretching.
- One lane per instrument in v1.
- Roadmap order (drums first, then bass, then pads/key).
- Stack: React + Tone.js + Vite + IndexedDB.
- Kanban as a markdown file.

## 11. Left to the builder
- Exact DSP: transient detection method, reese/pad synthesis details, grit algorithm.
- Project file format details.
- Component structure, state management library.
- The "Vary" generation rules (within: genre-plausible, editable, undoable).

## 12. Open — to decide with the owner before Phase 1 UI
- ~~**Look & feel** of the app~~ — decided 2026-12-15: drum-machine panel in the Alien Set palette, see `design/DESIGN.md` and `design/mockups/v3/chop-groove.html`.
