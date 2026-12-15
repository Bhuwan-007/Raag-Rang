import { VISUALS_CONFIG } from '../config/visuals';

export type Point2D = {
  x: number;
  y: number;
};

const DEG_TO_RAD = Math.PI / 180;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function centsToTargetRadius(cents: number, radiusR: number): number {
  const { radiusFloorRatio, radiusRangeRatio, maxCents } =
    VISUALS_CONFIG.position;
  const norm = Math.min(Math.abs(cents) / maxCents, 1);
  return radiusR * (radiusFloorRatio + radiusRangeRatio * norm);
}

export function applySoftEdge(r: number, radiusR: number): number {
  const { softEdgeStartRatio, softEdgeMarginRatio } = VISUALS_CONFIG.position;
  const threshold = softEdgeStartRatio * radiusR;
  if (r <= threshold) {
    return r;
  }
  const margin = softEdgeMarginRatio * radiusR;
  return threshold + margin * Math.tanh((r - threshold) / margin);
}

export function smoothRadius(
  currentR: number,
  targetR: number,
  dtMs: number,
): number {
  if (dtMs <= 0) {
    return currentR;
  }
  const alpha = 1 - Math.exp(-dtMs / VISUALS_CONFIG.position.radiusTauMs);
  return currentR + alpha * (targetR - currentR);
}

export function computeOmegaRadPerSec(pitchSpeedCentsPerSec: number): number {
  const {
    omegaMinDegPerSec,
    omegaMaxDegPerSec,
    pitchSpeedMaxCentsPerSec,
  } = VISUALS_CONFIG.position;
  const ratio = clamp(
    Math.abs(pitchSpeedCentsPerSec) / pitchSpeedMaxCentsPerSec,
    0,
    1,
  );
  const degPerSec =
    omegaMinDegPerSec + (omegaMaxDegPerSec - omegaMinDegPerSec) * ratio;
  return degPerSec * DEG_TO_RAD;
}

export function phraseStartAngleRad(phraseIndex: number, voice: 0 | 1): number {
  const baseDeg =
    (phraseIndex * VISUALS_CONFIG.position.phraseGoldenAngleDeg) % 360;
  const voiceOffset =
    voice === 1 ? VISUALS_CONFIG.duet.voice1OffsetDeg : 0;
  return ((baseDeg + voiceOffset) % 360) * DEG_TO_RAD;
}

export function computeLeapAngleDeltaRad(
  fromCents: number,
  toCents: number,
): number {
  const { leapDegPerSemitone, leapMaxDeg } = VISUALS_CONFIG.position;
  const dir = toCents >= fromCents ? 1 : -1;
  const semitones = Math.abs(toCents - fromCents) / 100;
  const deg = Math.min(semitones * leapDegPerSemitone, leapMaxDeg);
  return dir * deg * DEG_TO_RAD;
}

export function lowerOctaveDarkenFactor(cents: number): number {
  if (cents >= 0) {
    return 0;
  }
  const { lowerOctaveRampCents, lowerOctaveMaxDarken } =
    VISUALS_CONFIG.position;
  return (
    lowerOctaveMaxDarken * clamp(-cents / lowerOctaveRampCents, 0, 1)
  );
}

export function computeStrokeWidth(energy: number, shortSideS: number): number {
  const { baseWidthRatio, energyWidthRatio, energyExponent } =
    VISUALS_CONFIG.stroke;
  const clampedEnergy = clamp(energy, 0, 1);
  return (
    shortSideS *
    (baseWidthRatio +
      energyWidthRatio * Math.pow(clampedEnergy, energyExponent))
  );
}

export function computeWetness(voicedSecondsInPhrase: number): number {
  return clamp(
    voicedSecondsInPhrase / VISUALS_CONFIG.stroke.wetnessMaxSeconds,
    0,
    1,
  );
}

export function computeStampFeather(width: number, wetness: number): number {
  const { featherBaseRatio, featherWetnessScale } = VISUALS_CONFIG.stroke;
  return featherBaseRatio * width * (1 + featherWetnessScale * wetness);
}

export function polarToCanvas(
  cx: number,
  cy: number,
  r: number,
  thetaRad: number,
): Point2D {
  return {
    x: cx + r * Math.cos(thetaRad),
    y: cy + r * Math.sin(thetaRad),
  };
}

/**
 * Evaluates a uniform Catmull-Rom spline segment between p1 and p2 for t in [0, 1].
 */
export function catmullRomPoint(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number,
): Point2D {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function darkenHexColor(hex: string, darkenFactor: number): string {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) {
    return hex;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const scale = 1 - clamp(darkenFactor, 0, 1);
  const nr = Math.round(r * scale);
  const ng = Math.round(g * scale);
  const nb = Math.round(b * scale);
  return `rgb(${nr}, ${ng}, ${nb})`;
}
