import { describe, expect, it } from 'vitest';
import { VOICE_PRESET } from './presets';

describe('VOICE_PRESET', () => {
  it('defines the expected voice pitch range and tension weights', () => {
    expect(VOICE_PRESET.id).toBe('voice');
    expect(VOICE_PRESET.pitchRangeHz).toEqual([70, 1100]);
    expect(VOICE_PRESET.highPassHz).toBe(70);
    expect(VOICE_PRESET.brightnessCentroidRangeHz).toEqual([500, 3000]);
    const { jitter, brightness, register } = VOICE_PRESET.tensionWeights;
    expect(jitter + brightness + register).toBeCloseTo(1);
  });
});
