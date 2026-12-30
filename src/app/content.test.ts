import { describe, expect, it } from 'vitest';
import { getDailyFact, getRaagOfTheHour } from './content';

describe('content helpers', () => {
  it('never returns unverified facts', () => {
    expect(getDailyFact(new Date(2026, 0, 15))).toBeNull();
  });

  it('returns a time-of-day raag labelled according to tradition', () => {
    const dawn = getRaagOfTheHour(6);
    const dusk = getRaagOfTheHour(17);
    expect(dawn.note).toBe('according to tradition');
    expect(dusk.note).toBe('according to tradition');
    expect(dawn.raag).toBe('Bhairav');
    expect(dusk.raag).toBe('Yaman');
  });
});
