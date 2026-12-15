import type { StrokeEvent } from '../contracts';

export type FakePresetName =
  | 'heldSa'
  | 'heldSaWobble'
  | 'slowAscent'
  | 'descent'
  | 'saToPaLeap'
  | 'breathAndPhrase'
  | 'aalap';

const STEP_MS = 20;

function point(
  t: number,
  cents: number,
  energy = 0.55,
  brightness = 0.45,
  breathiness = 0.1,
): StrokeEvent {
  return {
    type: 'point',
    t,
    voice: 0,
    cents,
    energy,
    brightness,
    breathiness,
  };
}

/**
 * Generates deterministic StrokeEvent sequences for Phase 3 look tests.
 */
export function generateFakeEvents(preset: FakePresetName): StrokeEvent[] {
  const events: StrokeEvent[] = [];

  if (preset === 'heldSa') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 11000; t += STEP_MS) {
      events.push(point(t, 0, 0.5));
    }
    events.push({ type: 'phraseEnd', t: 11700, voice: 0 });
    return events;
  }

  if (preset === 'heldSaWobble') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 4000; t += STEP_MS) {
      const wobble = 5 * Math.sin((2 * Math.PI * 4 * t) / 1000);
      events.push(point(t, wobble, 0.5));
    }
    events.push({ type: 'phraseEnd', t: 4700, voice: 0 });
    return events;
  }

  if (preset === 'slowAscent') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 4000; t += STEP_MS) {
      const cents = (t / 4000) * 1200;
      events.push(point(t, cents, 0.4 + 0.3 * (t / 4000)));
    }
    events.push({ type: 'phraseEnd', t: 4700, voice: 0 });
    return events;
  }

  if (preset === 'descent') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 4000; t += STEP_MS) {
      const cents = 1200 - (t / 4000) * 1500;
      events.push(point(t, cents, 0.65 - 0.25 * (t / 4000)));
    }
    events.push({ type: 'phraseEnd', t: 4700, voice: 0 });
    return events;
  }

  if (preset === 'saToPaLeap') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 1200; t += STEP_MS) {
      events.push(point(t, 0, 0.5));
    }
    events.push({ type: 'leap', t: 1240, voice: 0, fromCents: 0, toCents: 702 });
    for (let t = 1240; t <= 2600; t += STEP_MS) {
      events.push(point(t, 702, 0.65));
    }
    events.push({ type: 'phraseEnd', t: 3300, voice: 0 });
    return events;
  }

  if (preset === 'breathAndPhrase') {
    events.push({ type: 'phraseStart', t: 0, voice: 0 });
    for (let t = 0; t <= 1500; t += STEP_MS) {
      events.push(point(t, (t / 1500) * 400, 0.55));
    }
    events.push({ type: 'breath', t: 1700, voice: 0 });
    for (let t = 2000; t <= 3200; t += STEP_MS) {
      events.push(point(t, 400 + ((t - 2000) / 1200) * 300, 0.6));
    }
    events.push({ type: 'phraseEnd', t: 3900, voice: 0 });

    events.push({ type: 'phraseStart', t: 4100, voice: 0 });
    for (let t = 4100; t <= 6000; t += STEP_MS) {
      events.push(point(t, 700 - ((t - 4100) / 1900) * 700, 0.5));
    }
    events.push({ type: 'phraseEnd', t: 6700, voice: 0 });
    return events;
  }

  // 2-minute aalap (120,000 ms)
  let t = 0;
  const motifTargets = [0, 200, 400, 702, 400, 900, 1200, 702, 200, -300, 0];
  let phraseIdx = 0;
  while (t < 118000) {
    events.push({ type: 'phraseStart', t, voice: 0 });
    const startCents = motifTargets[phraseIdx % motifTargets.length] ?? 0;
    const endCents = motifTargets[(phraseIdx + 1) % motifTargets.length] ?? 0;
    const phraseMs = 4200;
    for (let elapsed = 0; elapsed <= phraseMs; elapsed += STEP_MS) {
      const u = elapsed / phraseMs;
      const cents = startCents + (endCents - startCents) * u;
      const energy = 0.35 + 0.35 * Math.sin(Math.PI * u);
      events.push(point(t + elapsed, cents, energy));
      if (elapsed === 2000 && phraseIdx % 3 === 1) {
        events.push({ type: 'breath', t: t + elapsed + 200, voice: 0 });
        elapsed += 420;
      }
    }
    t += phraseMs + 20;
    events.push({ type: 'phraseEnd', t, voice: 0 });
    t += 900;
    phraseIdx++;
  }
  return events;
}
