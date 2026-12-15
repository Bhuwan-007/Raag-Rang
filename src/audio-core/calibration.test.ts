import { describe, expect, it } from 'vitest';
import type { VoiceFrame } from '../contracts';
import {
  calibrateFromFrames,
  hzToCents,
  manualCalibration,
  noteToHz,
} from './calibration';

function makeFrame(overrides: Partial<VoiceFrame>): VoiceFrame {
  return {
    t: 0,
    f0: null,
    cents: null,
    confidence: 0,
    rms: 0.001,
    centroid: 1000,
    flatness: 0.05,
    ...overrides,
  };
}

describe('hzToCents & noteToHz', () => {
  it('converts frequencies to cents relative to Sa', () => {
    expect(hzToCents(220, 220)).toBeCloseTo(0, 5);
    expect(hzToCents(440, 220)).toBeCloseTo(1200, 5);
    expect(hzToCents(110, 220)).toBeCloseTo(-1200, 5);
    expect(hzToCents(330, 220)).toBeCloseTo(701.955, 2);
  });

  it('computes note frequencies from A4 = 440 Hz', () => {
    expect(noteToHz('A', 4)).toBeCloseTo(440, 5);
    expect(noteToHz('C', 4)).toBeCloseTo(261.6256, 3);
    expect(noteToHz('A', 4, 50)).toBeCloseTo(440 * Math.pow(2, 50 / 1200), 3);
  });
});

describe('calibrateFromFrames & manualCalibration', () => {
  it('takes median of confident frames and sets loud level 12 dB above note', () => {
    const silence = [makeFrame({ rms: 0.001 }), makeFrame({ rms: 0.0012 })];
    const voiced = [
      makeFrame({ f0: 200, confidence: 0.4, rms: 0.05 }), // ignored
      makeFrame({ f0: 219, confidence: 0.9, rms: 0.05 }),
      makeFrame({ f0: 220, confidence: 0.95, rms: 0.05 }),
      makeFrame({ f0: 221, confidence: 0.9, rms: 0.05 }),
      makeFrame({ f0: 220, confidence: 0.92, rms: 0.05 }),
      makeFrame({ f0: 260, confidence: 0.85, rms: 0.05 }),
    ];
    const result = calibrateFromFrames(voiced, silence);
    expect(result.saHz).toBeCloseTo(220, 1);
    expect(result.loudLevelDb - result.noiseFloorDb).toBeGreaterThan(12);
  });

  it('supports manual Sa calibration', () => {
    const result = manualCalibration(138.59);
    expect(result.saHz).toBeCloseTo(138.59, 2);
    expect(result.loudLevelDb).toBeGreaterThan(result.noiseFloorDb);
  });
});
