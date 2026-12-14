# Prompts for Antigravity

Paste one at a time. Check "Done when" yourself and commit before the next.

## 0. Setup
**Read:** AGENTS.md and everything in docs/.
**Build:** first list anything unclear, conflicting or risky and wait for my answers. Then scaffold Vite + React + TypeScript (strict) with the folders and contracts in ARCHITECTURE.md, Vitest, and tokens.css from DESIGN.md.
**Don't:** add features or extra libraries.
**Done when:** dev server, build and tests all run.

## 1. Audio capture and pitch
**Read:** ARCHITECTURE.md (data flow, thresholds).
**Build:** mic capture with browser processing off, preset-based high-pass and pitch range, adaptive noise gate, AudioWorklet pitch tracking and features, and a debug panel (f0, confidence, RMS, centroid, flatness).
**Don't:** build calibration, gestures or painting.
**Done when:** synthetic 110, 220 and 440 Hz tones read within 10 cents in both presets, 60 and 2000 Hz do in Instrument, silence gives f0 = null, mic denial is handled, and you've told me how to test with my voice.

## 2. Calibration and events
**Read:** ARCHITECTURE.md (contracts, thresholds).
**Build:** Sa calibration (hold, plucks or manual), instrument note-ending, cents conversion, noise floor and loud level, confidence hysteresis, breath, phrase and leap detection, StrokeEvent output, and an event log that can be replayed.
**Don't:** detect gestures, raags or emotion.
**Done when:** tests show pauses of 150, 400 and 800 ms give nothing, breath and phraseEnd respectively, and a fast Sa to Pa jump gives one leap event.

## 3. Basic painting
**Read:** VISUALS.md (basics, position, stroke).
**Build:** 2D renderer with one round brush and a fake event generator with presets for the movements available so far.
**Don't:** add brushes, emotion colour or gesture marks.
**Done when:** a held Sa draws a small circle, rising and falling curve opposite ways, phrases rotate by 137.5 degrees, nothing leaves the paper, a breath visibly tapers, a leap makes a crisp corner,
holding Sa with a 5 cent wobble does not flicker, and the same seed and events give the same image.

## 4. Raag matcher
**Read:** ARCHITECTURE.md (raag matcher).
**Build:** matcher and raagDefinitions.json. Show each definition and its source so I can verify it.
**Don't:** use ML or change the renderer.
**Done when:** clear synthetic phrases match, random notes give Free Flow, and it shows listening before minVoicedSec.

## 5. MVP screens
**Read:** LAYOUT.md, DESIGN.md.
**Build:** Welcome, Calibrate, Studio and Finish, the raag label with manual override, high-resolution PNG export (re-rendered from the event log) and all error states.
**Don't:** hardcode colours or fonts.
**Done when:** the full flow works on desktop and phone, including with mic denied.

## 6. Gestures, brushes and emotion
**Read:** ARCHITECTURE.md (thresholds, emotion), VISUALS.md (brushes, gestures, colour).
**Build:** gesture detection in the documented order, gesture marks, three brushes, EmotionProvider and colour blending.
**Don't:** change polar geometry.
**Done when:** each gesture and boundary has a test (vibrato never fires harkat, one harkat makes one curl), colours and brushes change without visible jumps, and all VISUALS.md presets exist.

## 7. Texture and video
**Read:** ARCHITECTURE.md (stack).
**Build:** WebGL2 wet-pigment diffusion over 1 to 2 seconds on paper, and video export with a voice on/off toggle.
**Don't:** break PNG export or replay.
**Done when:** it holds near 60 fps on my phone, falls back without WebGL2, and muted videos have no audio track.

## 8. Duet and sharing
**Read:** PROJECT.md (scope, risks).
**Build:** first propose a plan for two-device duet, Pass the Brush and the Ragamala Wall, including signalling, storage, privacy and cost. Wait for approval.
**Don't:** add accounts or feeds, or upload anything without an explicit action.
**Done when:** (agreed in the plan).

## When the design is ready
I updated DESIGN.md and LAYOUT.md. Apply them to the UI only; leave audio-core and renderer logic unchanged. List anything in the design that conflicts with the docs.

## When something breaks
I did: [...]. I expected: [...]. I got: [...]. Reproduce it, explain the cause, then fix it and add a test.