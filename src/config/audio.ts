/**
 * Audio analysis, pitch tracking, and adaptive noise gate thresholds.
 */

export const AUDIO_CONFIG = {
  /** Minimum analysis window duration in ms (holds >= 2 periods of lowest voice pitch). */
  minWindowMs: 40,
  /** Minimum hop size in samples between analysis frames. */
  minHopSamples: 256,
  /** Target hop divisor relative to window size. */
  hopDivisor: 4,
  /** YIN cumulative mean normalized difference threshold. */
  yinThreshold: 0.15,
  /** Minimum confidence (1 - cmnd) to accept a pitch estimate. */
  minPitchConfidence: 0.5,
  /** Minimum RMS energy to attempt pitch detection. */
  minSignalRms: 1e-4,
  /** Adaptive noise gate parameters. */
  noiseGate: {
    initialFloorRms: 0.002,
    minFloorRms: 0.0005,
    openMultiplier: 2.5,
    /** Smoothing factor when signal is quieter than current floor (fast drop). */
    floorDecayAlpha: 0.15,
    /** Smoothing factor when signal is near/below gate (slow rise). */
    floorRiseAlpha: 0.02,
    /** Multiplier above floor where signal is considered active (freeze floor adaptation). */
    activeFreezeMultiplier: 2.0,
  },
  /** Small epsilon to prevent log(0) or division by zero in spectral math. */
  spectralEpsilon: 1e-12,
  /** Confidence hysteresis thresholds (ARCHITECTURE.md). */
  confidenceHysteresis: {
    start: 0.75,
    sustain: 0.6,
  },
  /** Phrase, breath, and leap thresholds (ARCHITECTURE.md). */
  events: {
    breathPauseMs: 200,
    phraseEndMs: 700,
    leapCents: 500,
    leapWindowMs: 150,
  },
  /** Calibration durations and defaults (ARCHITECTURE.md). */
  calibration: {
    silenceFloorMs: 1000,
    holdDurationMs: 3000,
    pluckDurationMs: 3500,
    minConfidentFrames: 5,
    defaultA4Hz: 440,
    loudHeadroomDb: 12,
    fallbackDynamicRangeDb: 30,
    minDynamicRangeDb: 12,
    defaultNoiseFloorDb: -55,
  },
  /** Breathiness flatness mapping (VISUALS.md). */
  breathinessFlatnessRange: [0.02, 0.35] as readonly [number, number],
} as const;

/**
 * Smallest power of two covering at least `minWindowMs` at `sampleRate`.
 */
export function computeWindowSize(
  sampleRate: number,
  minWindowMs: number = AUDIO_CONFIG.minWindowMs,
): number {
  const minSamples = Math.ceil((sampleRate * minWindowMs) / 1000);
  let size = 256;
  while (size < minSamples) {
    size *= 2;
  }
  return size;
}
