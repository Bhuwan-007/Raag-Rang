# Design: "Living Ragamala"

Everything visual here is meant to be changed. Colours, fonts and motion live in
`src/styles/tokens.css`; scenes in `src/config/scenes.ts`; copy in `src/content/`.
Components never hardcode a colour, font, duration or scene. Extend tokens.css, do not rename
existing tokens. Items are tagged **[MVP]** (build in Phase 5) or **[Later]**.

## Idea
A calm, handmade, always-moving world for music. Ink-wash landscapes and miniature-painting
accents on Wasli paper, with a flowing staff of Hindi swaras running through every screen.
Raag Rang's tradition ties each raag to a time of day and a season, so the world changes with
the raag (Megh Malhar brings rain) or, in Free Flow, with the visitor's local time.

## Themes (swappable)
The theme is a set of tokens set via `data-theme` on `<html>`. Only `ink-wash` is built now.

| Theme | Look | Status |
|---|---|---|
| `ink-wash` | Sumi-style ink hills and mist, pigment accents, gold leaf | [MVP] default |
| `woodblock` | Flat carved shapes, limited inks, visible paper grain | [Later] option |
| `miniature` | Dense Ragamala miniature motifs, saturated pigments | [Later] option |

## Colours
Keep these names. Values are placeholders; edit freely.

| Token | Value | Use |
|---|---|---|
| --paper | #F1E7D0 | canvas, panels |
| --ink | #2B2118 | text on paper |
| --accent | #9C3D2E | primary buttons |
| --gold | #B8923B | flourishes, highlights |
| --indigo | #2F3E66 | calm, tense (painting) |
| --crimson | #8E1F2F | intense, tense (painting) |
| --sage | #8A9A7B | calm, settled (painting) |
| --terracotta | #B5562F | intense, settled (painting) |
| --text-on-scene | per scene | text drawn over a scene; keep contrast at least 4.5:1 |

The four emotion colours drive the painting only. Scene colours (below) are separate and must
never be mistaken for them: keep scenes muted and desaturated next to the painting.

## Scene palettes [MVP]
Each scene sets sky top and bottom, hill tints (far to near), mist and accent.

| Scene | Sky | Hills | Mist | Accent |
|---|---|---|---|---|
| dawn | #F3D9B8 to #E8B6A0 | #C9A58F, #A98B7E | #F6EBDD | --gold |
| day | #F1E7D0 to #DCE5D3 | #A9B5A0, #7F9084 | #FFFDF5 | --sage |
| dusk | #E6A66B to #7A5C7A | #6A5470, #4A3F5C | #D9B6A0 | --gold |
| night | #1F2745 to #2F3E66 | #232B4D, #151A33 | #3A4670 | #E8D18A |
| megh-malhar | #3A4668 to #5B6A8C | #3E4A68, #2B3552 | #7E8BA8 | #2F8F83 (peacock teal) |

## Type
- Headings: Devanagari-capable serif. Placeholder: `'Tiro Devanagari Hindi', Georgia, serif`.
- Body: `system-ui`.
- Swara labels and the raag name use the heading face. Self-hosting fonts adds a dependency, so
  ask before adding one.

## Shape
- Spacing 4, 8, 16, 24, 40 px; corner radius 8 px (`--space-1..5`, `--radius`).
- Panels look like paper: `--paper` at 90% opacity, a soft edge, faint grain.
- Gold-leaf accents are thin lines or small dots, not fills.

## Motion: always flowing
Something gentle is always moving, on every screen. All motion reads its speed, density and
colours from tokens or scene config, so it can be retuned in one place.

| Element | Behaviour | Status |
|---|---|---|
| Ink-wash hills | 2 to 4 layers, slow parallax drift, mist breathing | [MVP] |
| Staff ribbon | see LAYOUT.md: flows across the screen; notes drift along it | [MVP] |
| Particles | per scene: dust motes, petals, rain, fireflies | [MVP] rain and motes |
| Scene change | cross-fade over 4 s, never a cut | [MVP] |
| Voice reaction | rain or particle intensity follows singing energy (smoothed) | [MVP] optional |
| Lightning, peacock, diya glow | Megh Malhar and later scenes | [MVP] lightning, [Later] rest |
| Cursor | soft ink ripple on tap or click | [MVP] optional |

Motion rules:
- 60 fps on desktop, 30 on phones. Scene layers may run at 30 fps even on desktop in the Studio.
- Pause all animation when the tab is hidden.
- `prefers-reduced-motion`: static scene, very slow drift, no particles.
- Three quality tiers (high, medium, low) chosen from measured frame time, never from the device name.
  Low = still image with gentle parallax.
- In the Studio, scene motion is dimmed ("calm mode") so the painting is the focus.

## Sound
Sound is off by default. Optional ambient (rain, tanpura) needs an explicit tap.
Never play any sound while the mic is open in the Studio, or it will paint.

## References
- Watercolour wash with a flowing staff and swaras (the user's reference image).
- Reel by the user (could not be opened): rain over an open landscape. Add notes here.