/**
 * Visual mapping constants from VISUALS.md.
 */

export const VISUALS_CONFIG = {
  position: {
    radiusFloorRatio: 0.08,
    radiusRangeRatio: 0.8,
    maxCents: 2400,
    radiusTauMs: 80,
    lowerOctaveRampCents: 150,
    lowerOctaveMaxDarken: 0.15,
    steadyPitchSpeedCentsPerSec: 50,
    omegaMinDegPerSec: 35,
    omegaMaxDegPerSec: 90,
    pitchSpeedMaxCentsPerSec: 600,
    leapDegPerSemitone: 6,
    leapMaxDeg: 90,
    leapHoldMs: 150,
    phraseGoldenAngleDeg: 137.5,
    softEdgeStartRatio: 0.85,
    softEdgeMarginRatio: 0.07,
  },
  stroke: {
    baseWidthRatio: 0.003,
    energyWidthRatio: 0.015,
    energyExponent: 0.7,
    wetnessMaxSeconds: 4,
    featherBaseRatio: 0.15,
    featherWetnessScale: 0.8,
    stampSpacingRatio: 0.2,
    breathTaperDurationMs: 500,
    breathMinWidthRatio: 0.2,
    breathRecoverMs: 100,
    breathCoastSpeedDecayPerSec: 3.5,
    phraseEndTaperMs: 100,
    phraseEndCoastStepScale: 0.35,
  },
  duet: {
    voice1OffsetDeg: 180,
  },
  fallbackColors: {
    paper: '#F1E7D0',
    ink: '#2B2118',
  },
} as const;
