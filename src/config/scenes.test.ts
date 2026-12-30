import { describe, expect, it } from 'vitest';
import { selectSceneId } from '../config/scenes';

describe('selectSceneId', () => {
  it('prioritizes manual raag over matched raag and time of day', () => {
    expect(
      selectSceneId({ manualRaag: 'Megh Malhar', matchedRaag: null, hour: 12 }),
    ).toBe('megh-malhar');
    expect(
      selectSceneId({ manualRaag: null, matchedRaag: 'Megh Malhar', hour: 2 }),
    ).toBe('megh-malhar');
  });

  it('falls back to time-of-day scenes when raag has no scene', () => {
    expect(
      selectSceneId({ manualRaag: null, matchedRaag: 'Yaman', hour: 6 }),
    ).toBe('dawn');
    expect(
      selectSceneId({ manualRaag: null, matchedRaag: null, hour: 11 }),
    ).toBe('day');
    expect(
      selectSceneId({ manualRaag: null, matchedRaag: null, hour: 17 }),
    ).toBe('dusk');
    expect(
      selectSceneId({ manualRaag: null, matchedRaag: null, hour: 23 }),
    ).toBe('night');
  });
});
