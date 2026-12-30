# Layout

Tags: **[MVP]** built in Phase 5, **[Later]** planned and documented only.
Use the full viewport (`100dvh`). Nothing sits in a narrow centred column; the scene fills the
screen and content floats on top of it.

## Shared pieces
- **Scene layer:** full-screen animated background (see SCENES.md). Behind everything.
- **Staff ribbon [MVP]:** a flowing line with 5 staff lines drifting in a gentle wave across the
  screen. The 8 swaras *सा रे ग म प ध नि सां* sit on it, in ascending order, drifting slowly along it.
  - Each note has its Devanagari label under it.
  - Tapping a note plays a soft placeholder tone and makes the note glow with an ink ripple.
    Disabled in the Studio while the mic is open.
  - Komal and tivra variants are not shown yet.
- **Top bar:** small logo, current raag label, mode switch. Minimal.
- **Modes:** Normal (default) shows the painting and almost no controls. Professional shows
  analysis next to the painting.

## Screens
### 1. Welcome [MVP]
    +--------------------------------------------------+
    |  scene + flowing ribbon across the whole screen  |
    |                                                  |
    |              Raag Rang                           |
    |        paint what you sing                       |
    |              [ Start ]                           |
    |                                                  |
    |   +---------------+   +----------------------+   |
    |   | Raag of the   |   | Did you know?        |   |
    |   | hour: Bhairav |   | (daily fact)         |   |
    |   +---------------+   +----------------------+   |
    +--------------------------------------------------+
- Scroll down for more sections:
  - **Instrument gallery [Later]:** one section per instrument (see below).
- "Raag of the hour" comes from the visitor's local time (src/content/raagTimes.json).
- The daily fact rotates by date from src/content/facts.json.

### 2. Calibrate [MVP]
- One calm step: "Sing your Sa and hold it".
- A ring fills over 3 seconds while a soft level meter shows the mic is hearing you.
- Result: "Your Sa: C#3". Buttons: Retry, Continue.
- Voice only. Pluck and manual Sa live under an "Advanced" link.
- Errors (no mic, denied, too quiet) are friendly and never red.

### 3. Studio [MVP]
Normal mode:

    +--------------------------------------------------+
    | logo        Listening... / Raag Bhupali    [mode]|
    |                                                  |
    |                +-----------+                     |
    |                |  PAINTING |   (largest square   |
    |                |   paper   |    that fits)       |
    |                +-----------+                     |
    |      [ Pause ]   [ Finish ]   [ Recalibrate ]    |
    +--------------------------------------------------+
- The scene is dimmed around the paper (calm mode).
- The raag label follows the matcher: "Listening...", "Closest to Raag X" or "Free Flow".
  A change of raag cross-fades the scene (e.g. Megh Malhar brings rain).

Professional mode:
- Desktop: a side panel beside the painting. Phone: a bottom sheet.
- Shows: live pitch and nearest swara (highlighted on the ribbon), cents, loudness, voiced time,
  raag status and confidence, current brush, arousal and tension meters, last events.
- This replaces the current test page, which is not a user screen.

### 4. Finish [MVP]
- The final painting large, with the raag stamp and an optional signature field.
- Buttons: Download PNG, Sing again. Video export [Later].

### 5. Ragamala Wall [Later]
Gallery grouped by raag, no profiles.

## Instrument gallery [Later]
A scrolling set of sections, one instrument each (tabla, bansuri or flute, guitar, sitar,
harmonium, more). Treat as a separate phase.
- **Figure:** an illustrated player in Ragamala miniature style, in the right posture
  (tabla seated cross-legged, guitar standing and holding it). Photoreal figures need licensed
  or commissioned video and are not interactive; keep as an option.
- **Interaction:** tap the real hit areas (tabla heads, strings, flute holes). The head or string
  visibly moves (tabla skin vibrates, strings oscillate).
- **Sound:** licensed recorded samples with at least 3 variations per note or stroke and 2
  strengths, picked at random so it never repeats. No synthesis.
- **Notation:** pitched instruments show swaras; the tabla shows bols (Dha, Na, Tin...), and
  the guitar maps frets to swaras.
- **Flow:** each note leaves the instrument as a note glyph, flows onto the ribbon and lights
  its swara.

## States to handle
Mic denied or missing, noisy room, silence (a gentle hint), unsupported browser, reduced motion,
low-performance device.

## Change guide
| To change | Edit |
|---|---|
| Colours, fonts, spacing | src/styles/tokens.css |
| Which scene shows for which raag or time | src/config/scenes.ts |
| Facts and raag timings | src/content/*.json |
| Turn features on or off | src/config/features.ts |
| Screen structure | src/app only; no styling constants in components |