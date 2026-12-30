import { AUDIO_CONFIG } from '../config/audio';
import type { VoiceFrame } from '../contracts';

export const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export type NoteName = (typeof NOTE_NAMES)[number];

export type CalibrationResult = {
  saHz: number;
  noiseFloorDb: number;
  loudLevelDb: number;
};

export function hzToCents(f0: number, saHz: number): number {
  if (f0 <= 0 || saHz <= 0) {
    return 0;
  }
  return 1200 * Math.log2(f0 / saHz);
}

export function rmsToDb(rms: number): number {
  return 20 * Math.log10(Math.max(rms, AUDIO_CONFIG.minSignalRms));
}

export function noteToHz(
  note: NoteName,
  octave: number,
  fineCents = 0,
  a4Hz: number = AUDIO_CONFIG.calibration.defaultA4Hz,
): number {
  const noteIndex = NOTE_NAMES.indexOf(note);
  const midi = (octave + 1) * 12 + noteIndex;
  const semitonesFromA4 = midi - 69 + fineCents / 100;
  return a4Hz * Math.pow(2, semitonesFromA4 / 12);
}

export function hzToNoteLabel(
  hz: number,
  a4Hz: number = AUDIO_CONFIG.calibration.defaultA4Hz,
): string {
  if (hz <= 0 || !Number.isFinite(hz)) {
    return '—';
  }
  const midi = Math.round(69 + 12 * Math.log2(hz / a4Hz));
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex] ?? 'C'}${octave}`;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    throw new Error('Cannot compute median of an empty list.');
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Computes Sa (Hz), ambient noise floor (dB), and starting loud level (dB)
 * from recorded voiced calibration frames (hold or plucks) and optional silence frames.
 */
export function calibrateFromFrames(
  frames: readonly VoiceFrame[],
  silenceFrames: readonly VoiceFrame[] = [],
): CalibrationResult {
  const confident = frames.filter(
    (f): f is VoiceFrame & { f0: number } =>
      f.f0 !== null && f.confidence >= AUDIO_CONFIG.confidenceHysteresis.start,
  );

  if (confident.length < AUDIO_CONFIG.calibration.minConfidentFrames) {
    throw new Error('Not enough steady pitched frames to calibrate Sa.');
  }

  const saHz = median(confident.map((f) => f.f0));
  const noteDb = median(confident.map((f) => rmsToDb(f.rms)));

  const noiseFloorDb =
    silenceFrames.length > 0
      ? median(silenceFrames.map((f) => rmsToDb(f.rms)))
      : AUDIO_CONFIG.calibration.defaultNoiseFloorDb;

  const loudLevelDb = Math.max(
    noteDb + AUDIO_CONFIG.calibration.loudHeadroomDb,
    noiseFloorDb + AUDIO_CONFIG.calibration.minDynamicRangeDb,
  );

  return { saHz, noiseFloorDb, loudLevelDb };
}

export function manualCalibration(
  saHz: number,
  silenceFrames: readonly VoiceFrame[] = [],
): CalibrationResult {
  if (saHz <= 0 || !Number.isFinite(saHz)) {
    throw new Error('Sa frequency must be a positive number.');
  }
  const noiseFloorDb =
    silenceFrames.length > 0
      ? median(silenceFrames.map((f) => rmsToDb(f.rms)))
      : AUDIO_CONFIG.calibration.defaultNoiseFloorDb;

  return {
    saHz,
    noiseFloorDb,
    loudLevelDb: noiseFloorDb + AUDIO_CONFIG.calibration.fallbackDynamicRangeDb,
  };
}
