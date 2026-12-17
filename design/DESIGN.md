# Visual Design Brief

Read this before any UI or asset work. When unsure, open the reference images in `design/refs/` and match them, not your own idea of "90s".

## Target

Early-to-mid 90s computer art as it looked coming out of POV-Ray, Imagine or Bryce on a 486, combined with the flat, technical graphic design of mid-90s UK drum and bass and Warp-era record sleeves. Serious, strange, slightly uncanny. Not cute, not ironic, not retro-kitsch.

## Two layers, two sets of rules

1. **Imagery** (splash screen, backgrounds, sample-pack and kit artwork, empty states): raytraced 3D look. Produced as rendered image assets, never faked with CSS.
2. **Interface** (sequencer, pads, knobs, mixer, menus): flat, high-contrast, technical. Must stay readable and fast. Chrome or gradients only as small accents, never on controls the user reads at a glance.

## References

All files are PNGs in `design/refs/`.

Imagery (raytraced 3D look):
- `2DICE.png`: marbled dice tumbling over a wood-grain floor, blue sky with blobby clouds. Procedural textures, hard shadows.
- `2ROMAN.png`: ring of fluted marble columns and arches on an infinite ochre plane. DKB-Trace render on a 486; long hard shadows.
- `AVN_MAC.png`: CRT monitor with a recursive screen, floating glass cube, split sphere, wireframe cone and blue pyramid. Objects floating for no reason.
- `BATWINGS.png`: gold ring logo standing on reflective blue water under a purple sky. Low horizon, mirror floor.
- `ALICE.png`: Victorian girl in front of jagged mountains and three huge banded planets, cyan and teal. Uncanny collage mood.
- `arena-14501660.png`: chrome Möbius strip over a sea of clouds, scattered glass octahedra.
- `arena-14501723.png`: purple chrome spheres floating over water, thin circular guide lines and glass stair blocks.
- `raytrace-01-sky.png`: raytraced sunset over water. Lavender to pink to orange to red gradient sky, flat sun disc. Source of the sunset sky colours.
- `raytrace-01-gold.png`: polished gold spheres and plates on grey marble, a clock face in the middle. Source of the gold and marble colours.
- `raytrace-02.png`: domed tower cities in front of a huge magenta planet in black space, blue glass domes, sandstone towers. Source of the alien set. Ignore its lens flare (see Imagery rules).

Graphic design (flyers, sleeves, packaging):
- `DcRPDucXkAEEhH3.png`: Fantazia 1992 rave flyer. Floating planets over a yellow grid floor, head sunk in the ground, sunset sky.
- `MM_Wipeout_Inline_01.png`: Designers Republic sleeve for the Wipeout soundtrack. Grids, thin rules, small caps codes, pictograms, `140 BPM` readout. Main reference for the interface layer.
- `arena-14501312.png`: Trailblazer game box. Speed lines, tilted tech type, HUD labels.

Before building a screen, look at the relevant refs and state in one line what you are taking from each.

## Palette

Sunset set (`raytrace-01-sky.png` for the sky, `raytrace-01-gold.png` for the gold):
- Sky: top `#9A8CCB`, mid `#E48AA0`, low `#F26A3A`, horizon `#D9442A`
- Gold: base `#C9B53A`, highlight `#F2E27A`
- Marble: `#D8D8DC`, veins `#8C8C94`

Alien set (`raytrace-02.png`):
- Ground: `#4A1A50`, `#8E2E70`
- Sky: `#12071A`
- Cobalt: `#1F2FC8` with pure white specular
- Terracotta: `#B9482A`
- Sandstone: `#CDB083`

Interface (approved 2026-12-15, "Alien Set" drum-machine panel, see `design/mockups/v3/chop-groove.html`):
- Chassis: vertical gradient `#7B3383` → `#5E2264` → `#4E1A55` → `#3F1346`, with a faint 1px horizontal brushed line every 3px; bevel highlight `#7A3A82`, bevel shadow `#35103A`
- Wells / recesses / screens: `#12071A` and pure black `#000`
- Labels (words): `#F1E3F3` with a 1px dark offset; silkscreen titles and section brackets: `#D9BF8C`
- Key caps: sandstone `#CDB083` (highlight `#E8D3AE`, shade `#8F7550`, lip `#6B5636`); dark keys `#2C2732`; selected cap cobalt `#1F2FC8`; go / play keys LED red
- LEDs and 7-segment readouts: lit `#FF4A2E`, unlit `#3A0F14`
- Waveform trace white `#FFFFFF` on black; selected slice cobalt; playhead LED red
- Nameplate: chrome gradient plate with engraved dark text; model badge on a sandstone plate
- Superseded: the earlier flat `#0E0E12` interface palette and the "one accent per screen" rule

## Imagery rules (3D look)

- Materials: polished chrome and gold, procedural marble/granite/wood, refractive glass, checkered or mirror floors.
- Shapes: spheres, tori, lathed objects, extruded spirals, blobs (metaballs), fluted columns.
- Lighting: hard point lights, sharp shadows, strong specular highlights. No soft global illumination, no depth of field, no bloom, no lens effects.
- Skies: smooth gradient sunsets, or black space with a large planet. Low horizon, usually an infinite plane or water.
- Composition: objects floating for no reason. Surreal, centered, close to symmetrical.
- Resolution: render at 640x480 or 800x600, reduce to 256 colours with Floyd-Steinberg dithering, then scale up with nearest-neighbour. Never smooth-upscale.
- It should look like 1993 software trying hard, not like modern Blender.

## Interface rules

- Inspired by mid-90s Designers Republic / Warp design: strict grids, thin rules, small all-caps labels, part numbers and codes (e.g. `CH.04 / BRK-AMEN / 172BPM`), pictogram icons, hazard stripes used sparingly.
- Do not copy real Designers Republic, Warp or Wipeout logos, team marks or icons. Inspired by, not reproduced.
- Hard edges: border radius 0 or 2px.
- No blurred shadows. Depth comes only from hard edges: 1-2px bevels, recessed wells, and a solid key lip up to 4px.
- The screen is a drum-machine front panel (TR-727 / TR-909 / Volca as references, never copied): raised sub-panels on the chassis, keys sitting in dark wells, an LED above every step and option key, vertical faders with tick scales, a cartridge slot for the loaded break.
- Section titles are silkscreen text with bracket lines, never filled colour strips.
- Key caps may use a subtle vertical gradient. Chrome gradient only on the nameplate.
- Numbers: 7-segment LED readouts (DSEG7 Classic, OFL) for tempo, swing and fader values; monospace for everything else; right-aligned.
- Motion: snappy and stepped (`steps()` easing or short linear). No spring or bounce.

## Typography

- Display: wide geometric sans (Michroma or Syncopate), all caps, wide letter spacing.
- UI labels: same family at small sizes, or a condensed grotesk.
- Readouts (BPM, bars, levels): 7-segment LED (DSEG7 Classic) on displays, IBM Plex Mono elsewhere.
- Never: rounded friendly sans, script fonts, novelty "retro" fonts.

## Never

- Vaporwave cliches: pink/teal neon grid, palm trees, Greek bust, Windows 95 windows, VHS scanlines.
- Modern UI defaults: glassmorphism, soft drop shadows, big rounded cards, pastel gradients, generic SaaS dashboard layout.
- Emoji anywhere in the UI.
- Photorealism.

## Asset pipeline

- Write scenes in POV-Ray scene language in `design/scenes/*.pov` so every asset can be re-rendered.
- Render: `povray +Idesign/scenes/NAME.pov +Odesign/renders/NAME.png +W640 +H480 +A0.3`
- Reduce colours: `magick design/renders/NAME.png -dither FloydSteinberg -colors 256 design/renders/NAME-256.png`
- Upscale: `magick design/renders/NAME-256.png -filter point -resize 200% assets/img/NAME.png`
  (ImageMagick 6: use `convert` instead of `magick`.)
- Reference images in `design/refs/` are for reference only and must not ship in the build.

## How to work

- One screen at a time. Get it approved before moving on.
- After any visual change, take a screenshot (e.g. with Playwright) and compare it against the refs. Say what matches and what doesn't before calling it done.
- If a request conflicts with this brief, ask instead of guessing.
- A new control isn't done until it has a help entry in `src/ui/help/content.ts` and a matching `data-help` tag on the panel. `src/ui/help/coverage.test.tsx` enforces it, and HELP's SHOW ME relies on it.