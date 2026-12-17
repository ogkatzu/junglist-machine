# Junglist Machine — Board

Spec: [docs/superpowers/specs/2026-12-14-jungelist-machine-design.md](docs/superpowers/specs/2026-12-14-jungelist-machine-design.md)

## 🎯 Next
- [ ] v0.6 Export: WAV render
- [ ] EXPORT FILE asks for a file name: offer the project name as the starting value, but let the user type another name for the `.jungle` file
- [ ] Built-in starter breaks: one or two breaks ready to load from the cartridge, so new users can play without hunting for an Amen. Needs audio we may redistribute (CC0 / clearly licensed, or our own render); the real Winstons recording is under copyright

## 🔨 In Progress
- [ ] v0.5 Arrange — branch `v0.5-arrange`, awaiting listen test and merge

## 📋 Backlog
**Phase 1 — Chop & Groove**
- [x] Load break (drag & drop)
- [x] Waveform view + auto-chop (8/16/32, by hits)
- [x] Draggable slice markers, audition slices
- [x] Fit-to-tempo (break length in bars)
- [x] Per-slice pitch / reverse / volume / length
- [x] Step-grid groove (1/2/4 bars), choke, per-step tweaks
- [x] Vary button
- [x] Multiple named patterns
- [x] Undo/redo

**Phase 2 — Timeline, save & export**
- [x] Timeline lanes & clips (drums lane; more lanes arrive with their phases)
- [x] Section markers, loop region
- [ ] Mute/solo/volume per lane (once there is more than one lane)
- [x] Autosave + project list (IndexedDB)
- [x] Project file export/import
- [ ] WAV export (offline render)

**Phase 3 — Bass**
- [ ] Sub + Reese synth with blend, presets
- [ ] Key-locked mono note grid with glide

**Phase 4 — Pads & key**
- [ ] Global key & scale
- [ ] Pad synth + presets
- [ ] Progression presets + chord grid
- [ ] Bass follows pads (rhythm templates)

**Phase 5 — Vocal chops**
- [ ] Chopper for any sample + vox step grid
- [ ] In-key pitch shifting

**Phase 6 — FX & polish**
- [ ] Per-lane FX strip (filter, grit, delay, reverb)
- [ ] Master compressor + limiter
- [ ] Filter automation

**Phase 7 — Later**
- [ ] Other breaks workflow, MP3 export, more presets, Mac app wrapper

**💡 Distant future (side quest, can be a separate agent)**
- [ ] Beat-synced raytraced animation: a few short pre-rendered POV-Ray clips (steady orb spin, kick "pulse", snare "wobble"), dithered to 256 colours, packed into image strips; the app switches clips to match what's playing and steps frames on the audio clock

## 🐛 Bugs
- _none yet_

## ✅ Done
- [x] v0.4 Save — merged (PR #3), tagged v0.4.0
- [x] v0.3.1 Polish — merged (PR #2), tagged v0.3.1
  - [x] Phase 1 review minors (tails after Stop, eject lamp, empty undo steps, slice readout, load error, buffer ids, mid-bar start, fader cancel, waveform redraw)
  - [x] v0.3 leftovers (NaN roll, SPARSE stays sparse, hand-set drums survive re-chop)
  - [x] REDO key, keyboard pads, design pass
- [x] v0.3.0 Rolls & groove presets — listen-tested, merged (PR #1), tagged v0.3.0
  - [x] Rolls ×2/×3/×4 per step
  - [x] 8 groove presets (AMEN, 2-STEP, HALF, THINK, CHOP, GHOST, SPARSE, FILL)
  - [x] Steady random: press the lit preset for a fresh take
  - [x] Better drum guessing + DRUM keys to correct a slice by hand (after your first listen test) — listen-tested
- [x] Brainstorm & design spec (approved 2026-12-14)
- [x] Phase 0 implementation plan written (2026-12-14)
- [x] Phase 0: project setup (Vite + TypeScript + React + Tone.js)
- [x] Phase 0: song data model
- [x] Phase 0: audio engine + transport (play/stop/tempo, Space key)
- [x] Phase 0: metronome click at 170 BPM
- [x] Phase 1 Chop & Groove, v0.2.0 — listen-tested with a real Amen (2026-12-15)
- [x] Project docs: README, CHANGELOG (2026-12-15)
- [x] Look & feel: Chop + Groove v3 drum-machine panel, Alien Set palette (approved 2026-12-15, `design/mockups/v3/chop-groove.html`)
