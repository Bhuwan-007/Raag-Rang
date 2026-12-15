import { describe, expect, it } from 'vitest';
import { VOICE_PRESET } from '../config/presets';
import type { StrokeEvent, VoiceFrame } from '../contracts';
import { PhraseAnalyzer } from './analyzer';

const SA_HZ = 220;

function voicedFrame(t: number, f0 = SA_HZ, confidence = 0.9, rms = 0.05): VoiceFrame {
  return {
    t,
    f0,
    cents: null,
    confidence,
    rms,
    centroid: 1200,
    flatness: 0.05,
  };
}

function silentFrame(t: number): VoiceFrame {
  return {
    t,
    f0: null,
    cents: null,
    confidence: 0,
    rms: 0.001,
    centroid: 0,
    flatness: 0,
  };
}

function createAnalyzer(): PhraseAnalyzer {
  return new PhraseAnalyzer({
    saHz: SA_HZ,
    preset: VOICE_PRESET,
    noiseFloorDb: -55,
    loudLevelDb: -20,
  });
}

describe('PhraseAnalyzer', () => {
  it('applies confidence hysteresis (0.75 to start, 0.60 to sustain)', () => {
    const analyzer = createAnalyzer();

    // 0.70 is below 0.75 start threshold -> no phraseStart
    expect(analyzer.processFrame(voicedFrame(0, SA_HZ, 0.7))).toEqual([]);

    // 0.80 starts phrase
    const startEvents = analyzer.processFrame(voicedFrame(20, SA_HZ, 0.8));
    expect(startEvents.map((e) => e.type)).toEqual(['phraseStart', 'point']);

    // 0.65 sustains phrase (>= 0.60)
    const sustainEvents = analyzer.processFrame(voicedFrame(40, SA_HZ, 0.65));
    expect(sustainEvents.map((e) => e.type)).toEqual(['point']);

    // 0.55 drops below 0.60 -> unvoiced (no point)
    expect(analyzer.processFrame(voicedFrame(60, SA_HZ, 0.55))).toEqual([]);
  });

  it('gives nothing for a 150 ms pause', () => {
    const analyzer = createAnalyzer();
    analyzer.processFrame(voicedFrame(0));

    const pauseEvents: StrokeEvent[] = [];
    for (let t = 50; t <= 150; t += 50) {
      pauseEvents.push(...analyzer.processFrame(silentFrame(t)));
    }
    expect(pauseEvents).toEqual([]);
  });

  it('gives one breath event for a 400 ms pause and keeps the phrase open', () => {
    const analyzer = createAnalyzer();
    analyzer.processFrame(voicedFrame(0));

    const pauseEvents: StrokeEvent[] = [];
    for (let t = 50; t <= 450; t += 50) {
      pauseEvents.push(...analyzer.processFrame(silentFrame(t)));
    }
    expect(pauseEvents.map((e) => e.type)).toEqual(['breath']);

    // Resuming at 500 ms continues the same phrase (no second phraseStart).
    const resumeEvents = analyzer.processFrame(voicedFrame(500));
    expect(resumeEvents.map((e) => e.type)).toEqual(['point']);
  });

  it('gives breath then phraseEnd for an 800 ms pause', () => {
    const analyzer = createAnalyzer();
    analyzer.processFrame(voicedFrame(0));

    const pauseEvents: StrokeEvent[] = [];
    for (let t = 50; t <= 850; t += 50) {
      pauseEvents.push(...analyzer.processFrame(silentFrame(t)));
    }
    expect(pauseEvents.map((e) => e.type)).toEqual(['breath', 'phraseEnd']);
  });

  it('emits one leap event for a fast Sa to Pa jump', () => {
    const analyzer = createAnalyzer();
    const paHz = SA_HZ * 1.5; // +701.96 cents

    const events: StrokeEvent[] = [
      ...analyzer.processFrame(voicedFrame(0, SA_HZ)),
      ...analyzer.processFrame(voicedFrame(20, SA_HZ)),
      ...analyzer.processFrame(voicedFrame(60, paHz)),
      ...analyzer.processFrame(voicedFrame(80, paHz)),
    ];

    const leaps = events.filter((e) => e.type === 'leap');
    expect(leaps).toHaveLength(1);
    expect(leaps[0]).toMatchObject({
      type: 'leap',
      t: 60,
    });
    if (leaps[0]?.type === 'leap') {
      expect(leaps[0].fromCents).toBeCloseTo(0, 1);
      expect(leaps[0].toCents).toBeCloseTo(701.96, 1);
    }
  });
});
