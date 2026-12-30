# Raag Rang: Living Ragamala Engine

## Idea
Sing or hum, and the app paints your voice on a handmade Wasli-paper canvas.
Inspired by Indian classical vocals (swara, raag, meend, harkat, Navarasa) but open to any style.
It is not a tuner and nothing counts as a mistake.

## Core flow
1. Allow microphone.
2. Calibrate Sa: hold a comfortable note for about 3 seconds.
3. Optionally pick a raag; otherwise the app listens and suggests the closest match.
4. Sing; the painting grows live.
5. Finish, then export a PNG or video.

## Voice to paint
| Voice | Paint |
|---|---|
| Pitch relative to Sa | Distance from centre and angle |
| Sustain | Continuity, thickness, wetness |
| Harkat / murki | Curls, splatters, gold flecks |
| Meend (smooth glide over 100 cents) | Wide sweeping arcs |
| Vibrato / gamak | Ripples, density changes |
| Timbre | Brush: charcoal (deep), reed pen (bright), watercolour (breathy) |
| Arousal and tension | Smoothly blended palette: ivory/ochre/sage (calm), indigo (calm, tense), crimson/terracotta (intense) |

## Composition rules
- Canvas centre is Sa. Moving away goes outward; returning to Sa draws inward.
- Ascending phrases curve clockwise, descending counter-clockwise.
- Sudden leaps make sharp turns.
- A breath pause (700 ms or more of silence) ends the phrase; the next starts rotated by 137.5 degrees. A long held note does not end a phrase in v1.
- Soft boundaries keep paint on the sheet.

## Scope
- **v1 (MVP):** voice and solo melodic instruments (bansuri, violin, sitar, guitar lines), mic, calibration, pitch and features, 2D painting, auto raag detection (beta), PNG export.
- **v2:** brushes by timbre, continuous emotion palette, wet diffusion, video export with or without voice.
- **v3:** two-device duet (Jugalbandi, Sangam), Pass the Brush links, Ragamala Wall by raag.
- **Later / experimental:** single-mic duet, music-mood ML model, 3D, nyasa-based phrase breaks (only when a long hold on Sa or Vadi comes with a clear fade-out).

## Known risks
- A tanpura or drone in the room can confuse pitch and phrase detection; use headphones for backing drones.
- Chords and percussion do not paint reliably in v1.
- Speech emotion models are not built for singing. v2 uses a continuous acoustic field.
- Raag matching can be wrong if Sa calibration is off, or for songs that only share a raag's notes.
- One pitch tracker cannot reliably separate two overlapping voices, so duets use two devices first.
- The same audio-core should be reusable later for a voice-driven game.
- Visual content lives in `src/styles/tokens.css`, `src/config/scenes.ts`, `src/config/features.ts`, and `src/content/`.
- Musical facts must never be invented; all raag/historical content requires verified sources.
- All animations must follow the motion rules in docs/DESIGN.md.