import { describe, expect, it } from 'vitest';
import { computeWindowSize } from '../config/audio';
import { VOICE_PRESET } from '../config/presets';
import { detectPitchYin } from './pitch';

function makeSine(hz: number, sampleRate: number, length: number, amplitude = 0.5): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  }
  return buf;
}

function centsError(measuredHz: number, targetHz: number): number {
  return Math.abs(1200 * Math.log2(measuredHz / targetHz));
}

describe('detectPitchYin (Voice preset)', () => {
  const [minHz, maxHz] = VOICE_PRESET.pitchRangeHz;

  for (const sampleRate of [44100, 48000, 96000]) {
    it.each([110, 220, 440])(
      'reads %i Hz within 10 cents at %i Hz sample rate',
      (targetHz) => {
        const windowSize = computeWindowSize(sampleRate);
        const signal = makeSine(targetHz, sampleRate, windowSize);
        const result = detectPitchYin(signal, sampleRate, minHz, maxHz);

        expect(result.f0).not.toBeNull();
        expect(result.confidence).toBeGreaterThan(0.8);
        expect(centsError(result.f0!, targetHz)).toBeLessThan(10);
      },
    );
  }

  it('returns f0 = null for silence', () => {
    const silence = new Float32Array(computeWindowSize(48000));
    const result = detectPitchYin(silence, 48000, minHz, maxHz);
    expect(result.f0).toBeNull();
    expect(result.confidence).toBe(0);
  });

  it('returns f0 = null for deterministic broadband noise', () => {
    const length = computeWindowSize(48000);
    const noise = new Float32Array(length);
    let seed = 12345;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      noise[i] = (seed / 0xffffffff) * 2 - 1;
    }
    const result = detectPitchYin(noise, 48000, minHz, maxHz);
    expect(result.f0).toBeNull();
  });
});
