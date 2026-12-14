import { AUDIO_CONFIG } from '../config/audio';

export type PitchResult = {
  f0: number | null;
  confidence: number;
};

/**
 * YIN pitch detector with parabolic interpolation.
 * Pure function with no Web Audio or DOM dependencies.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  minHz: number,
  maxHz: number,
  threshold: number = AUDIO_CONFIG.yinThreshold,
): PitchResult {
  const length = buffer.length;
  if (length < 4 || sampleRate <= 0 || minHz <= 0 || maxHz <= minHz) {
    return { f0: null, confidence: 0 };
  }

  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxTau = Math.min(Math.ceil(sampleRate / minHz), length - 2);
  if (minTau >= maxTau) {
    return { f0: null, confidence: 0 };
  }

  const integrationLength = length - maxTau;
  if (integrationLength < 2) {
    return { f0: null, confidence: 0 };
  }

  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < integrationLength; j++) {
      const delta = (buffer[j] ?? 0) - (buffer[j + tau] ?? 0);
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau] ?? 0;
    cmnd[tau] = runningSum > 0 ? ((diff[tau] ?? 0) * tau) / runningSum : 1;
  }

  // Find the first local minimum below threshold within [minTau, maxTau].
  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    const val = cmnd[tau] ?? 1;
    if (val < threshold) {
      while (tau + 1 <= maxTau && (cmnd[tau + 1] ?? 1) < (cmnd[tau] ?? 1)) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback to global minimum in [minTau, maxTau] if none crossed threshold.
  if (bestTau === -1) {
    let minVal = Infinity;
    for (let tau = minTau; tau <= maxTau; tau++) {
      const val = cmnd[tau] ?? 1;
      if (val < minVal) {
        minVal = val;
        bestTau = tau;
      }
    }
  }

  if (bestTau === -1) {
    return { f0: null, confidence: 0 };
  }

  const rawCmnd = cmnd[bestTau] ?? 1;
  const confidence = Math.max(0, Math.min(1, 1 - rawCmnd));
  if (confidence < AUDIO_CONFIG.minPitchConfidence) {
    return { f0: null, confidence };
  }

  let refinedTau = bestTau;
  if (bestTau > 1 && bestTau < maxTau) {
    const s0 = cmnd[bestTau - 1] ?? rawCmnd;
    const s1 = rawCmnd;
    const s2 = cmnd[bestTau + 1] ?? rawCmnd;
    const denom = 2 * (s0 - 2 * s1 + s2);
    if (Math.abs(denom) > AUDIO_CONFIG.spectralEpsilon) {
      const shift = (s0 - s2) / denom;
      if (Math.abs(shift) <= 1) {
        refinedTau = bestTau + shift;
      }
    }
  }

  const f0 = sampleRate / refinedTau;
  if (f0 < minHz || f0 > maxHz || !Number.isFinite(f0)) {
    return { f0: null, confidence: 0 };
  }

  return { f0, confidence };
}
