# Architecture

## Stack
- Vite, React, TypeScript; Vitest for tests
- Web Audio API with AudioWorklet (YIN or MPM pitch tracking)
- Canvas 2D for strokes; WebGL2 shader for wet diffusion (v2)
- MediaRecorder for video (v2); PeerJS for duet, Supabase + Cloudflare R2 for sharing (v3)

## Data flow
mic -> high-pass (preset) -> AudioWorklet (features) -> analyzer (musical events)
    -> StrokeEvent stream -> renderer -> canvas
The same stream is recorded for replay, duet and future 3D.

## Folders
src/
  contracts/   shared types only
  audio-core/  capture, worklet, pitch, features, gestures, calibration
  renderer/    geometry, brushes, palettes, diffusion, export
  app/         React screens and components
  net/         duet and sharing (v3)
  config/      thresholds, mappings
  styles/      tokens.css

## Contracts (starting point)
```ts
type VoiceFrame = {
  t: number;            // ms since session start
  f0: number | null;    // Hz, null when unvoiced
  cents: number | null; // relative to Sa
  confidence: number;   // 0..1
  rms: number;
  centroid: number;
  flatness: number;
};

type StrokeEvent =
  | { type: 'phraseStart'; t: number; voice: 0 | 1 }
  | { type: 'point'; t: number; voice: 0 | 1; cents: number; energy: number;
      brightness: number; breathiness: number }
  | { type: 'gesture'; t: number; voice: 0 | 1; kind: 'meend' | 'harkat' | 'vibrato' | 'wideVibrato' | 'gamak';
      strength: number }
  | { type: 'affect'; t: number; voice: 0 | 1; arousal: number; tension: number }
  | { type: 'breath'; t: number; voice: 0 | 1 }
  | { type: 'leap'; t: number; voice: 0 | 1; fromCents: number; toCents: number }
  | { type: 'raag'; t: number; voice: 0 | 1; status: 'listening' | 'matched' | 'freeFlow';
      raag: string | null; confidence: number }
  | { type: 'phraseEnd'; t: number; voice: 0 | 1 };
```

## Interfaces
- `AudioEngine`: `start(preset): Promise<void>`, `stop()`, `calibrate(): Promise<number>` (Sa in Hz), `onEvent(callback): () => void`, `onFrame(callback): () => void`
- `Renderer`: `init(canvas, seed)`, `push(event)`, `tick(t)` (advances animation during silence), `clear()`, `exportPNG(): Promise<Blob>`

## Starting thresholds (in src/config/, tune with real singing)
| Setting | Value |
|---|---|
| Pitch range and high-pass | set by input preset, below |
| Pitch confidence (hysteresis) | 0.75 to start, 0.60 to sustain; recalibrate for the chosen pitch library |
| Soft breath pause | 200 ms to under 700 ms: taper the stroke, keep the phrase |
| Phrase ends | silence of 700 ms or more |
| Leap | 500 cents or more within 150 ms |
| Meend | monotonic glide over 100 cents lasting at least 150 ms |
| Vibrato | regular, 4 to 8 Hz, span 30 to 120 cents |
| Wide vibrato | regular, 3 to 8 Hz, span over 120 cents, without strong RMS pulsing |
| Gamak | regular, 3 to 7 Hz, span over 120 cents, with strong RMS pulsing |
| Harkat / murki | irregular, at least 2 reversals in 350 ms, each swing at least 60 cents |

Order of checks: test for regular oscillation (vibrato, wide vibrato, gamak) first.
Only movement that fails that test can be a harkat.
"Strong RMS pulsing" is a tunable config value.

## Input presets (`src/config/presets.ts`)
v1 builds the Voice preset only (Instrument mode is deferred until requested). Keep preset values in `src/config/presets.ts`.

| Setting | Voice | Instrument (deferred) |
|---|---|---|
| Pitch range | 70 to 1100 Hz | 55 to 2200 Hz |
| High-pass | 70 Hz | 45 Hz |
| Brightness centroid range | 500 to 3000 Hz | 800 to 5000 Hz |
| Tension weights (jitter / brightness / register) | 0.50 / 0.30 / 0.20 | 0.60 / 0.15 / 0.25 |

- Instrument values are untested starting points.
- The analysis window must be the smallest power of two covering at least 40 ms at the actual sample rate (e.g. 2048 samples at 48 kHz).
- Instrument mode also ends a note when level falls 30 dB below that phrase's peak, so ringing
  and sympathetic strings do not hold the phrase open. Tune by testing.
- v1 supports one melody at a time. Chords and percussion are not supported.

## Calibration
Accept any of:
1. A held note of about 3 seconds.
2. Two or three plucks of Sa (take the median pitch of confident frames).
3. A manual picker: note, octave and fine tune (A4 = 440 Hz by default).

## Emotion (continuous affect)
`EmotionProvider` outputs `arousal` and `tension`, each 0..1, with tunable exponential smoothing.
```
arousal = 0.55 * energy + 0.30 * min(pitchSpeed / 600, 1) + 0.15 * attack
tension = wJitter * jitter + wBrightness * brightness + wRegister * clamp(cents / 1800, 0, 1)
```
where `wJitter`, `wBrightness`, and `wRegister` come from the active input preset.
- energy: loudness in dB from noise floor (0) to loud level (1). Measure the floor in 1 s of silence
  at calibration. Loud level starts 12 dB above the calibration note and rises with louder singing.
- attack: loudness rise in the first 100 ms of a note, 0 to 20 dB mapped to 0..1.
- jitter: mean deviation of pitch from its 100 ms moving average, 5 to 40 cents mapped to 0..1.
  Hold the last value during gestures and leaps, so ornaments do not read as strain.
- Only the upper register adds tension. Komal swaras are not treated as "heavy".

The renderer blends pigments continuously in OKLCH. A music-mood model can be added later behind the same interface.

## Raag matcher (v1, beta)
- Input: session and rolling 12-swara dwell histograms (weighted by hold duration) and note transitions.
- Data: `src/config/raagDefinitions.json`: Yaman, Bhupali, Bhairav, Bhairavi, Malkauns,
  Shivaranjani, Desh, Megh Malhar, Kafi, Bageshri. A person must verify the definitions.
- Score must penalise notes outside the raag. Plain cosine similarity is not enough.
- A match needs both a minimum score and a clear lead over the second best.
- Updates every 1 to 2 seconds.

| Config | Start value |
|---|---|
| minVoicedSec | 20 |
| minScore | 0.6 (untuned placeholder) |
| minMargin | 0.08 (untuned placeholder) |

States: `listening` (before minVoicedSec, shows "Listening..."), `matched` ("Closest to Raag X"),
`freeFlow` ("Free Flow"). Manual selection is optional and overrides the matcher.