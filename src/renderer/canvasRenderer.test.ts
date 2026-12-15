import { describe, expect, it } from 'vitest';
import { PaintPipeline, type Stamp } from './canvasRenderer';
import { generateFakeEvents } from './fakeEvents';
import { lowerOctaveDarkenFactor } from './geometry';

const SIZE = 800;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = SIZE / 2;

function runPipeline(
  events: ReturnType<typeof generateFakeEvents>,
  seed = 42,
): Stamp[] {
  const stamps: Stamp[] = [];
  const pipeline = new PaintPipeline({
    width: SIZE,
    height: SIZE,
    seed,
    sink: (s) => stamps.push(s),
  });
  for (const event of events) {
    pipeline.push(event);
    pipeline.tick(event.t);
  }
  return stamps;
}

describe('PaintPipeline & fakeEvents (Phase 3)', () => {
  it('draws a small circle around centre for a held Sa', () => {
    const stamps = runPipeline(generateFakeEvents('heldSa'));
    expect(stamps.length).toBeGreaterThan(20);

    const radii = stamps.map((s) => Math.hypot(s.x - CX, s.y - CY));
    for (const r of radii) {
      expect(r).toBeCloseTo(R * 0.08, 0);
    }

    // Should sweep through multiple quadrants
    const xs = stamps.map((s) => s.x - CX);
    const ys = stamps.map((s) => s.y - CY);
    expect(Math.max(...xs)).toBeGreaterThan(R * 0.05);
    expect(Math.min(...xs)).toBeLessThan(-R * 0.05);
    expect(Math.max(...ys)).toBeGreaterThan(R * 0.05);
    expect(Math.min(...ys)).toBeLessThan(-R * 0.05);
  });

  it('curves rising and falling phrases in opposite angular directions', () => {
    const risingStamps = runPipeline(generateFakeEvents('slowAscent'));
    const fallingStamps = runPipeline(generateFakeEvents('descent'));

    const angle = (s: Stamp) => Math.atan2(s.y - CY, s.x - CX);
    const unwrapDelta = (a: Stamp, b: Stamp) => {
      let d = angle(b) - angle(a);
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return d;
    };

    const risingDelta = unwrapDelta(risingStamps[0]!, risingStamps[15]!);
    const fallingDelta = unwrapDelta(fallingStamps[0]!, fallingStamps[15]!);
    expect(risingDelta).toBeGreaterThan(0);
    expect(fallingDelta).toBeLessThan(0);
  });

  it('rotates successive phrases by 137.5 degrees', () => {
    const stamps: Stamp[] = [];
    const pipeline = new PaintPipeline({
      width: SIZE,
      height: SIZE,
      seed: 7,
      sink: (s) => stamps.push(s),
    });

    // Phrase 0
    pipeline.push({ type: 'phraseStart', t: 0, voice: 0 });
    pipeline.push({
      type: 'point',
      t: 0,
      voice: 0,
      cents: 0,
      energy: 0.5,
      brightness: 0.5,
      breathiness: 0.1,
    });
    const firstPhraseCount = stamps.length;
    pipeline.push({ type: 'phraseEnd', t: 100, voice: 0 });
    pipeline.tick(250);

    // Phrase 1
    const beforeSecond = stamps.length;
    pipeline.push({ type: 'phraseStart', t: 300, voice: 0 });
    pipeline.push({
      type: 'point',
      t: 300,
      voice: 0,
      cents: 0,
      energy: 0.5,
      brightness: 0.5,
      breathiness: 0.1,
    });

    const p0 = stamps[firstPhraseCount - 1]!;
    const p1 = stamps[beforeSecond]!;
    const a0 = Math.atan2(p0.y - CY, p0.x - CX);
    const a1 = Math.atan2(p1.y - CY, p1.x - CX);
    const degDiff = (((a1 - a0) * 180) / Math.PI + 360) % 360;
    expect(degDiff).toBeCloseTo(137.5, 1);
  });

  it('keeps all paint inside the paper via soft edge', () => {
    const stamps: Stamp[] = [];
    const pipeline = new PaintPipeline({
      width: SIZE,
      height: SIZE,
      seed: 1,
      sink: (s) => stamps.push(s),
    });
    pipeline.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 1000; t += 20) {
      pipeline.push({
        type: 'point',
        t,
        voice: 0,
        cents: 4800,
        energy: 1,
        brightness: 0.5,
        breathiness: 0.1,
      });
    }

    for (const s of stamps) {
      const r = Math.hypot(s.x - CX, s.y - CY);
      expect(r + s.radius).toBeLessThan(R);
    }
  });

  it('visibly tapers stroke width during a breath', () => {
    const stamps: Stamp[] = [];
    const pipeline = new PaintPipeline({
      width: SIZE,
      height: SIZE,
      seed: 3,
      sink: (s) => stamps.push(s),
    });

    pipeline.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 400; t += 20) {
      pipeline.push({
        type: 'point',
        t,
        voice: 0,
        cents: t,
        energy: 0.8,
        brightness: 0.5,
        breathiness: 0.1,
      });
    }
    const widthBeforeBreath = stamps[stamps.length - 1]!.radius;

    pipeline.push({ type: 'breath', t: 600, voice: 0 });
    for (let t = 650; t <= 1100; t += 50) {
      pipeline.tick(t);
    }
    const widthAtEndOfBreath = stamps[stamps.length - 1]!.radius;
    expect(widthAtEndOfBreath).toBeLessThan(widthBeforeBreath * 0.35);
  });

  it('makes a crisp corner on a Sa to Pa leap', () => {
    const stamps = runPipeline(generateFakeEvents('saToPaLeap'));
    expect(stamps.length).toBeGreaterThan(20);

    // Distance from centre jumps from ~0.08 R to ~0.314 R
    const radii = stamps.map((s) => Math.hypot(s.x - CX, s.y - CY));
    expect(Math.min(...radii)).toBeCloseTo(R * 0.08, 0);
    expect(Math.max(...radii)).toBeGreaterThan(R * 0.3);
  });

  it('does not flicker when holding Sa with a 5 cent wobble', () => {
    const stamps = runPipeline(generateFakeEvents('heldSaWobble'));
    expect(stamps.length).toBeGreaterThan(20);

    // Darken factor for -5 cents is at most 0.5% (no octave jump/flicker)
    expect(lowerOctaveDarkenFactor(-5)).toBeCloseTo(0.005, 4);
    expect(lowerOctaveDarkenFactor(5)).toBe(0);

    for (const s of stamps) {
      const r = Math.hypot(s.x - CX, s.y - CY);
      expect(r).toBeGreaterThan(R * 0.078);
      expect(r).toBeLessThan(R * 0.085);
    }
  });

  it('produces the exact same stamps for the same seed and events', () => {
    const events = generateFakeEvents('aalap');
    const runA = runPipeline(events, 12345);
    const runB = runPipeline(events, 12345);
    expect(runA).toEqual(runB);
  });
});
