# Raag Rang: Agent Rules

Raag Rang is a web app that listens to live singing and paints an evolving artwork.
Read these before writing code:
- docs/PROJECT.md (what and why)
- docs/ARCHITECTURE.md (structure and contracts)
- docs/VISUALS.md (how sound becomes paint)
- docs/LAYOUT.md and docs/DESIGN.md (UI)

## Working style
- Build one phase at a time (docs/PROMPTS.md). Stop after each phase and report what was done and how to test it.
- Share a short plan before changing more than a few files.
- If a requirement is unclear or conflicts with another, ask. Do not guess.
- Do not add features or dependencies that were not requested without asking.

## Code
- TypeScript strict mode. No `any` without a comment explaining why.
- `src/audio-core` and `src/renderer` must not import React or each other. They may both import from `src/contracts` and `src/config`.
- React is a thin UI shell. Never put per-frame audio or drawing data in React state.
- All musical thresholds and visual mappings live in config files, not inline numbers.
- Randomness in the renderer is seeded, so a replay gives the same painting.
- Unit test pitch, cents and gesture logic with synthetic signals.

## Product
- No fail states: no scores, no "wrong note", no red error styling for singing.
- Audio stays on the device. Nothing is uploaded without an explicit user action.
- getUserMedia: echoCancellation, noiseSuppression and autoGainControl are all false.
- Target 60 fps on a mid-range phone.
- Colours, fonts and spacing come only from design tokens (docs/DESIGN.md).
- Visual content lives in `src/styles/tokens.css`, `src/config/scenes.ts`, `src/config/features.ts`, and `src/content/`.
- Never invent musical facts.
- Animation must follow the motion rules in docs/DESIGN.md.

## Out of scope unless asked
3D mode, profiles, followers, feeds, comments.