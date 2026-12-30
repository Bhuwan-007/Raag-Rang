import { describe, expect, it } from 'vitest';
import { replayEventsToStamps } from './export';
import { generateFakeEvents } from './fakeEvents';

describe('replayEventsToStamps (high-res PNG export)', () => {
  it('scales coordinates cleanly to 2048x2048 and is deterministic for the same seed', () => {
    const events = generateFakeEvents('saToPaLeap');
    const a = replayEventsToStamps(events, 77, 2048);
    const b = replayEventsToStamps(events, 77, 2048);

    expect(a.length).toBeGreaterThan(20);
    expect(a).toEqual(b);
    for (const s of a) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(2048);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(2048);
    }
  });
});
