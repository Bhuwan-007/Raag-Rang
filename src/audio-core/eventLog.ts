import type { StrokeEvent } from '../contracts';

/**
 * Records a session's StrokeEvent stream and supports synchronous or timed replay.
 */
export class EventLog {
  private events: StrokeEvent[] = [];

  record(event: StrokeEvent): void {
    this.events.push(event);
  }

  recordAll(events: readonly StrokeEvent[]): void {
    for (const event of events) {
      this.events.push(event);
    }
  }

  getEvents(): readonly StrokeEvent[] {
    return this.events;
  }

  clear(): void {
    this.events = [];
  }

  toJSON(): string {
    return JSON.stringify(this.events);
  }

  static fromJSON(json: string): EventLog {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid event log JSON.');
    }
    const log = new EventLog();
    log.events = parsed as StrokeEvent[];
    return log;
  }

  replaySync(callback: (event: StrokeEvent) => void): void {
    for (const event of this.events) {
      callback(event);
    }
  }

  replay(
    callback: (event: StrokeEvent) => void,
    onDone?: () => void,
  ): () => void {
    if (this.events.length === 0) {
      onDone?.();
      return () => {};
    }

    const baseT = this.events[0]?.t ?? 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;

    this.events.forEach((event, index) => {
      const delayMs = Math.max(0, event.t - baseT);
      const timer = setTimeout(() => {
        if (cancelled) {
          return;
        }
        callback(event);
        if (index === this.events.length - 1) {
          onDone?.();
        }
      }, delayMs);
      timers.push(timer);
    });

    return () => {
      cancelled = true;
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }
}
