import { describe, expect, it } from 'vitest';
import { RAAG_CONFIG } from '../config/raag';
import rawDefinitions from '../config/raagDefinitions.json';
import { RaagMatcher } from './raagMatcher';

function feedSwaraSequence(
  matcher: RaagMatcher,
  swaras: readonly number[],
  totalSeconds: number,
  stepMs = 100,
): number {
  let t = 0;
  let idx = 0;
  const steps = Math.ceil((totalSeconds * 1000) / stepMs);
  for (let i = 0; i < steps; i++) {
    const swara = swaras[idx % swaras.length] ?? 0;
    matcher.pushPoint(t, swara * 100);
    t += stepMs;
    if (i % 5 === 4) {
      idx++;
    }
  }
  return t;
}

describe('RaagMatcher', () => {
  it('returns listening before minVoicedSec (20s)', () => {
    const matcher = new RaagMatcher();
    feedSwaraSequence(matcher, [0, 2, 4, 7, 9], 10);
    expect(matcher.getTotalVoicedSec()).toBeLessThan(RAAG_CONFIG.minVoicedSec);
    expect(matcher.evaluate()).toEqual({
      status: 'listening',
      raag: null,
      confidence: 0,
    });
  });

  it('matches each of the 10 defined raags on clear synthetic phrases', () => {
    for (const def of rawDefinitions.raags) {
      const matcher = new RaagMatcher();
      // Build a phrase from characteristic transitions + vadi/samvadi emphasis
      const sequence: number[] = [];
      for (const pair of def.characteristicTransitions) {
        if (pair[0] !== undefined && pair[1] !== undefined) {
          sequence.push(pair[0], pair[1]);
        }
      }
      sequence.push(def.vadi, def.vadi, def.samvadi, 0);

      feedSwaraSequence(matcher, sequence, 25);
      const result = matcher.evaluate();
      expect(result.status).toBe('matched');
      expect(result.raag).toBe(def.name);
      expect(result.confidence).toBeGreaterThanOrEqual(RAAG_CONFIG.minScore);
    }
  });

  it('returns freeFlow for random chromatic notes', () => {
    const matcher = new RaagMatcher();
    let seed = 1337;
    const randomSwaras: number[] = [];
    for (let i = 0; i < 60; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      randomSwaras.push(seed % 12);
    }

    feedSwaraSequence(matcher, randomSwaras, 25);
    const result = matcher.evaluate();
    expect(result.status).toBe('freeFlow');
    expect(result.raag).toBeNull();
  });

  it('supports manual override and returning to auto', () => {
    const matcher = new RaagMatcher();
    matcher.setManualRaag('Yaman');
    expect(matcher.evaluate()).toEqual({
      status: 'matched',
      raag: 'Yaman',
      confidence: 1,
    });

    matcher.setManualRaag(null);
    expect(matcher.evaluate().status).toBe('listening');
  });

  it('throttles emitted raag events to updateIntervalMs', () => {
    const matcher = new RaagMatcher();
    const first = matcher.maybeEmit(0);
    expect(first?.type).toBe('raag');

    expect(matcher.maybeEmit(500)).toBeNull();
    const next = matcher.maybeEmit(RAAG_CONFIG.updateIntervalMs);
    expect(next?.type).toBe('raag');
  });
});
