# Jungelist Machine — Board

Spec: [docs/superpowers/specs/2026-12-14-jungelist-machine-design.md](docs/superpowers/specs/2026-12-14-jungelist-machine-design.md)

## 🎯 Next
- [ ] Review Phase 0 plan & choose execution method

## 🔨 In Progress
- _nothing yet_

## 📋 Backlog
**Phase 0 — Foundation**
- [ ] Project setup (Vite + TypeScript + React + Tone.js)
- [ ] Song data model
- [ ] Audio engine skeleton + transport (play/stop/tempo, Space key)
- [ ] Metronome click at 170 BPM

**Phase 1 — Chop & Groove**
- [ ] Decide look & feel (mockups)
- [ ] Load break (drag & drop)
- [ ] Waveform view + auto-chop (8/16/32, by hits)
- [ ] Draggable slice markers, audition slices
- [ ] Fit-to-tempo (break length in bars)
- [ ] Per-slice pitch / reverse / volume / length
- [ ] Step-grid groove (1/2/4 bars), choke, per-step tweaks
- [ ] Vary button
- [ ] Multiple named patterns
- [ ] Undo/redo

**Phase 2 — Timeline, save & export**
- [ ] Timeline lanes & clips
- [ ] Section markers, loop region, mute/solo/volume
- [ ] Autosave + project list (IndexedDB)
- [ ] Project file export/import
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

## 🐛 Bugs
- _none yet_

## ✅ Done
- [x] Brainstorm & design spec (approved 2026-12-14)
- [x] Phase 0 implementation plan written (2026-12-14)
