# Rolls & Groove Presets: design (v0.3.0)

Approved in conversation on 2026-12-15. This is a Phase 1 add-on and lands before Phase 2.
Parent spec: [2026-12-14-jungelist-machine-design.md](2026-12-14-jungelist-machine-design.md). UI follows [design/DESIGN.md](../../../design/DESIGN.md).

## Why

The owner tested Phase 1 with a real Amen break and it sounds and looks right. Two gaps remain:

1. **Fast repeats.** The owner can't play a quick triple snare: one step plays its hit only once.
2. **Knowing the order.** The owner's main problem is knowing which hit goes where. Hand-built grooves end up as "total chaos". VARY is liked but only changes a few steps; the owner wants something that changes the whole groove and still sounds right.

Success means:
- picking a named groove and hearing a real jungle beat built from the loaded break, within a minute;
- dealing fresh takes of it that keep the beat's footing;
- tweaking from there.

## Goals
- A **roll** setting per step (×1, ×2, ×3, ×4) that repeats the step's hit evenly inside that step.
- **Groove presets:** 8 named classic grooves, written as drum roles (kick, snare, ghost, hat, crash). They are filled with the loaded break's own slices, chosen by the kind the loader tagged.
- **Steady random:** pressing the lit preset again deals a fresh take. It keeps where the kicks and snares land and changes which slices play, the ghost notes and the rolls.

## Non-goals
- No change to VARY. It stays the small-tweak button.
- No user-saved presets. Saving belongs to Phase 2.
- No re-tagging of slices by hand. The kind the loader assigned is trusted, with fallbacks (below).

## Anti-goals
- A preset that sounds like chaos. Every preset and every dealt take keeps the snare backbeat and the bar-start kick where the preset puts them.
- Losing the owner's work without a way back. Applying a preset or dealing a take is one undo step.

## Approaches considered
1. **Role-based presets + seeded steady random** (chosen). Presets name roles, not slice numbers, so they work on any break. Randomness stays inside a fixed skeleton.
2. **Fixed slice-number presets for the Amen only.** Rejected: breaks other than the Amen would sound wrong, and slice numbers change with the chop setting.
3. **A fully random generator with rules.** Rejected: this is the "chaos" the owner wants to avoid. A named skeleton gives a result they can recognise and come back to.

## Rolls
- `Step.roll: 1 | 2 | 3 | 4`, default 1.
- The engine plays `roll` hits spaced evenly across the step, starting at the step's swung start time.
  - Hit *i* (counting from 0) plays at volume × 0.85^i.
  - Each hit lasts at most one roll gap, so the hits don't smear together. Choke applies between them as usual.
- UI: a **ROLL** key in the SLICE plate, next to BACKWARDS.
  - Each press cycles ×1 → ×2 → ×3 → ×4 → ×1.
  - An LED or the label under the key shows the current value.
  - A step key whose step rolls shows a small mark.

## Groove presets
Eight presets, each two bars long. Their order, keys and names (decided by Claude; the owner can rename them):

| Key | Name | Character |
|---|---|---|
| AMEN | Amen as-is | the break in its original order (what loading gives today) |
| 2-STEP | Two-step roller | the classic DnB kick–snare two-step |
| HALF | Halftime | one snare per bar, heavy and slow-feeling |
| THINK | Think-style shuffle | hats on the off-beats, a swung shuffle |
| CHOP | Choppage | busy, cut-up Amen-style edit |
| GHOST | Ghost roller | sparse kicks and snares, rolling quiet ghost notes |
| SPARSE | Breakdown | almost empty: crash, one snare (for intros and breakdowns) |
| FILL | Drop fill | a groove bar, then a snare roll into the drop |

Role grids are 16 steps per bar. `K` = kick, `S` = snare, `g` = ghost, `H` = hat, `C` = crash, `.` = rest. A digit after a role is its roll value. The grids are Claude's call: they're tuned by ear after the build, and the skeleton rules below are what tests pin.

```
2-STEP  K...S.....K.S... | K...S..g..K.S.g.
HALF    K.......S....... | K.....K.S.....g.
THINK   K.HgS.H.K.HgS.Hg | K.HgS.H.K.HgSgHg
CHOP    K.g.S.gSK.KgS.gK | K.g.S.gS..KgS.S2S3
GHOST   K.g.S..g.gK.S.g. | K.g.S..g.gK.Sgg2.
SPARSE  C............... | ........S.......
FILL    K...S.....K.S... | K...S.S.SgS.S2S3S4S4
```
(Rolls attach to the step before the digit, so a bar can be written with more than 16 characters. Each bar still has 16 steps.)

### Filling roles with slices
- **First take:** each role uses the first slice of that kind in break order.
- **Missing kind fallbacks:**
  - ghost → snare at ghost volume;
  - hat → ghost → snare at ghost volume;
  - crash → kick;
  - kick → slice 0;
  - snare → the first slice that isn't a kick.
- **Volumes:** K, S and C play at 0.9; g at 0.45; H at 0.6. Pitch is 0, not reversed, not muted.
- **Pattern length:** 1 bar uses the preset's bar 1. 2 bars uses it as written. 4 bars plays it twice.
- **AMEN** isn't role-based. It writes the original-order pattern, the same as loading a break does.

### Steady random (dealing a take)
Pressing the lit preset key deals a fresh take. It is seeded (like VARY) so a take can be reproduced, and it is one undo step.

What a take keeps:
- every K, S and C position;
- the bar-start step.

What a take changes:
- each K/S/C hit picks a random slice of its kind (the fallbacks apply);
- each ghost has a 25% chance to drop out, and a 25% chance to move one step earlier or later onto an empty step;
- up to 2 new ghosts on empty odd steps (one-in-three chance each);
- a 50% chance that one ghost or snare, never on beat 1, gets a ×2 or ×3 roll;
- for AMEN: slices are swapped for others of the same kind at non-protected positions, as VARY does today.

The preset's key lamp shows which preset the current pattern last came from. The pattern stores that preset's id. Editing steps doesn't clear the lamp; pressing a different preset moves it.

### UI
- A new **GROOVES** plate with 8 keys in two rows of four. Each key has its short name under it.
- The keys are disabled while no break is loaded.
- The plate's placement is decided at build time against DESIGN.md. The result goes through a visual check, with a screenshot shown to the owner before merge.

## Constraints
- Same stack and rules as Phase 1: TDD, the song stays plain JSON, every action goes through the reducer with undo, the engine reads the latest song on every 16th.
- Version **0.3.0**, built on its own branch, with a CHANGELOG entry.

## Left to the builder
- Exact step-key mark and ROLL readout styling, within DESIGN.md.
- How seeds are drawn (the time, as VARY does).

## Addendum: drum guessing and DRUM keys (after the first listen test)

The owner's listen test found 2-STEP playing slice 01 for every hit. The drum guesser judged each slice alone against fixed limits, and on real breaks (cymbal ringing through every hit) it called almost everything a snare. Approved fix:

- **Guessing against the whole break.** At each slice start, measure how much the bass (<150 Hz), body (150 Hz–3 kHz) and top (>6 kHz) jump compared with the 40 ms before. A kick is dull for its body or carries real bass. A snare is bright for its body with little bass. A hat jumps only in the top. A crash is top-heavy and rings past 0.4 s. A small body jump is a ghost. The beat grid (from the break's bar length) settles close calls: beats 1 and 3 lean kick, 2 and 4 snare. If no kick is found (bass-cut breaks), hits on beats 1 and 3 clearly duller than the snares become kicks. Tuned against the rhythm-lab Amen pack (20 files) and the Ed Solo breaks.
- **DRUM keys.** KICK / SNARE / HAT / GHOST / CRASH keys sit next to CHOP INTO. The picked slice's drum is lit blue and named in the read line (`SLICE 03 / 16 · SNARE`). Pressing a key sets that slice's drum, as one undo step. A small mark under each slice on the waveform shows its drum.
- **Grooves follow the correction.** A groove whose pattern is still exactly its first take is laid again with the new drum. An edited one is left alone, and pressing the groove applies the correction.
- **Safety net.** A role preset's snare never plays the kick's slice when the break has more than one slice.
- Re-chopping guesses again and drops hand-set drums. That's accepted: the slices themselves change.
