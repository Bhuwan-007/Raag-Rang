# Visuals: how sound becomes paint

All numbers are starting values. Keep them in `src/config/visuals.ts` and tune by eye.

## Basics
- S = canvas short side, R = S / 2. Sizes are relative, so exports scale cleanly.
- Motion is driven by event time `t`, never the frame clock, so replay matches live.
- All randomness comes from a seeded generator.

## Position (polar, Sa at centre)
- Radius: `r = R * (0.08 + 0.80 * min(|cents| / 2400, 1))`, smoothed with tau = 80 ms.
  The 0.08 floor keeps a held Sa drawing a small circle instead of a dot.
- Lower octave uses the same radius in a darker shade. Ramp from 0% darker at 0 cents to
  15% at -150 cents and below, so wobbling around Sa does not flicker.
- Angle: `theta += dir * omega * dt`
  - dir: +1 rising (clockwise on screen), -1 falling. Keep the last dir while pitch is steady
    (under 50 cents per second).
  - omega: 35 to 90 degrees per second, scaling with pitch speed up to 600 cents per second.
- Sudden leap (`leap` event): add `dir * min(semitones * 6, 90)` degrees, snap r to the new
  radius (no tau), break the spline and draw a straight segment. Hold drawing back by 150 ms
  so the slide into the new note is never painted as a curve.
- Phrase n starts at `theta = (n * 137.5) mod 360`.
- Soft edge: if r > 0.85R, `r = 0.85R + 0.07R * tanh((r - 0.85R) / 0.07R)`.

## Stroke
- energy (0..1): loudness in dB, normalised between the noise floor and the singer's loud level.
- Width: `w = S * (0.003 + 0.015 * energy^0.7)`
- Wetness: `min(voiced seconds in phrase / 4, 1)`. Stamp feather = `0.15w * (1 + 0.8 * wetness)`.
  In v2 it also scales the shader's bleed distance.
- Smoothing: Catmull-Rom through points; stamp spacing 0.2w.
- Soft breath (`breath` event at 200 ms of silence): the brush coasts along its last direction,
  slowing, while width falls smoothly to 20% by 700 ms. If singing resumes, width recovers over 100 ms.
- Phrase end (700 ms): finish the tip to zero within 100 ms and lift.

## Brushes (v2)
Chosen at the start of each phrase from the previous phrase's averages (the first uses reed pen):
breathiness > 0.6 gives watercolour, else brightness > 0.55 gives reed pen, else charcoal.
Require a margin of 0.05 past a threshold before switching.
brightness = spectral centroid on a log scale, mapped to 0..1 over the preset's range.
breathiness = spectral flatness, 0.02 to 0.35 mapped to 0..1 (clamped).

| Brush | Recipe |
|---|---|
| Charcoal | width 1.3w, 16 jittered grains per stamp, alpha 0.25, broken up by paper grain |
| Reed pen | flat nib at 40 degrees, width `w * (0.25 + 0.75 * abs(sin(direction - 40)))`, alpha 0.9 |
| Watercolour | width 2.2w, 4 offset soft layers, alpha 0.05 each, feathered edge |

v1 uses one round brush in `--ink`.

## Gestures
Meend, vibrato, wide vibrato and gamak repeat every 200 ms while active. Harkat fires once,
when it completes (no new reversal for 150 ms), with a 400 ms cooldown.
Mark size and splatter count scale with `strength` (0..1).

| Gesture | Mark |
|---|---|
| Meend | one smooth arc, width 1.2w |
| Vibrato | sideways ripple, amplitude 0.5w |
| Wide vibrato | sideways ripple, amplitude 1.2w |
| Gamak | ripple amplitude 1.0w plus pulsing pigment density |
| Harkat | small curl (radius 1.5w), 8 to 20 splatters, a few `--gold` flecks |

## Colour (v2)
Blend four anchors by arousal and tension (bilinear, OKLCH, shortest hue path):

| | low tension | high tension |
|---|---|---|
| low arousal | `--sage` | `--indigo` |
| high arousal | `--terracotta` | `--crimson` |

Smooth arousal and tension with tau = 1.5 s. Paint the active phrase on its own transparent layer, one per voice, with normal blending.
Composite that layer onto the paper with multiply (live on screen, then permanently at phrase end),
so a stroke does not darken against itself.

Raag does not affect colour; it is only the UI label and the PNG stamp.

## Duet (v3)
Voice 1 starts 180 degrees from voice 0 and uses a different brush.

## Look test
The fake event generator needs presets: held Sa, slow ascent, descent, Sa to Pa leap, meend,
harkat, vibrato, gamak and a 2-minute aalap. The aalap should read as one balanced figure.