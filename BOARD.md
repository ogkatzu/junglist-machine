# Junglist Machine — Board

Spec: [docs/superpowers/specs/2026-12-14-jungelist-machine-design.md](docs/superpowers/specs/2026-12-14-jungelist-machine-design.md)

## 🎯 Next
- [ ] Phase 1 polish: deferred review minors (tails after Stop, frozen lamp after eject, no-op undo steps, stale slice readout, sticky load error, buffer key collision, mid-bar start, fader pointercancel, waveform redraw cost) + slice keyboard audition + Redo key + `/unslop` pass on the real screen
- [ ] v0.3 leftovers: guard a NaN roll from a damaged saved song, check SPARSE fresh takes stay sparse, keep hand-set drums when re-chopping
- [ ] Write Phase 2 plan (Timeline, save & export)

## 🔨 In Progress
- (nothing)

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

**💡 Distant future (side quest, can be a separate agent)**
- [ ] Beat-synced raytraced animation: a few short pre-rendered POV-Ray clips (steady orb spin, kick "pulse", snare "wobble"), dithered to 256 colours, packed into image strips; the app switches clips to match what's playing and steps frames on the audio clock

## 🐛 Bugs
- _none yet_

## ✅ Done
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
