import { describe, expect, it } from 'vitest';
import { computeRms, computeSpectralFeatures } from './features';

describe('computeRms', () => {
  it('returns 0 for silence and ~1/sqrt(2) for a unit sine wave', () => {
    expect(computeRms(new Float32Array(1024))).toBe(0);

    const sampleRate = 48000;
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate);
    }
    expect(computeRms(buf)).toBeCloseTo(Math.SQRT1_2, 2);
  });
});

describe('computeSpectralFeatures', () => {
  it('finds centroid near 440 Hz and low flatness for a pure tone', () => {
    const sampleRate = 48000;
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) {
      buf[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }
    const { centroid, flatness } = computeSpectralFeatures(buf, sampleRate);
    expect(centroid).toBeGreaterThan(410);
    expect(centroid).toBeLessThan(470);
    expect(flatness).toBeLessThan(0.05);
  });

  it('finds high flatness for broadband noise', () => {
    const buf = new Float32Array(2048);
    let seed = 98765;
    for (let i = 0; i < buf.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      buf[i] = (seed / 0xffffffff) * 2 - 1;
    }
    const { flatness } = computeSpectralFeatures(buf, 48000);
    expect(flatness).toBeGreaterThan(0.35);
  });
});
