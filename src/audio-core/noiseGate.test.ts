import { describe, expect, it } from 'vitest';
import { AdaptiveNoiseGate } from './noiseGate';

describe('AdaptiveNoiseGate', () => {
  it('keeps gate closed during silence and opens on voiced RMS', () => {
    const gate = new AdaptiveNoiseGate();

    for (let i = 0; i < 20; i++) {
      expect(gate.process(0.0002)).toBe(false);
    }

    expect(gate.process(0.05)).toBe(true);
    // Floor should stay low and not jump to the voiced level.
    expect(gate.currentFloorRms).toBeLessThan(0.005);
  });
});
