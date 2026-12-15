import { describe, expect, it, vi } from 'vitest';
import type { StrokeEvent } from '../contracts';
import { EventLog } from './eventLog';

describe('EventLog', () => {
  const sampleEvents: StrokeEvent[] = [
    { type: 'phraseStart', t: 100, voice: 0 },
    {
      type: 'point',
      t: 150,
      voice: 0,
      cents: 0,
      energy: 0.5,
      brightness: 0.4,
      breathiness: 0.1,
    },
    { type: 'phraseEnd', t: 900, voice: 0 },
  ];

  it('serializes and replays synchronously in order', () => {
    const log = new EventLog();
    log.recordAll(sampleEvents);

    const restored = EventLog.fromJSON(log.toJSON());
    const replayed: StrokeEvent[] = [];
    restored.replaySync((e) => replayed.push(e));

    expect(replayed).toEqual(sampleEvents);
  });

  it('replays events on their relative timestamps', () => {
    vi.useFakeTimers();
    try {
      const log = new EventLog();
      log.recordAll(sampleEvents);

      const received: string[] = [];
      let done = false;
      log.replay(
        (e) => received.push(e.type),
        () => {
          done = true;
        },
      );

      vi.advanceTimersByTime(0);
      expect(received).toEqual(['phraseStart']);

      vi.advanceTimersByTime(50);
      expect(received).toEqual(['phraseStart', 'point']);

      vi.advanceTimersByTime(750);
      expect(received).toEqual(['phraseStart', 'point', 'phraseEnd']);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
