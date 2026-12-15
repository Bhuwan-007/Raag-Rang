import { AUDIO_CONFIG } from '../config/audio';
import type { InputPreset, StrokeEvent, VoiceFrame } from '../contracts';
import { hzToCents, rmsToDb } from './calibration';

export type PhraseAnalyzerOptions = {
  saHz: number;
  preset: InputPreset;
  noiseFloorDb: number;
  loudLevelDb: number;
  voice?: 0 | 1;
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Converts VoiceFrame streams into musical StrokeEvents:
 * phraseStart, point, leap, breath, and phraseEnd.
 */
export class PhraseAnalyzer {
  private readonly saHz: number;
  private readonly preset: InputPreset;
  private readonly noiseFloorDb: number;
  private readonly voice: 0 | 1;

  private loudLevelDb: number;
  private isVoiced = false;
  private phraseActive = false;
  private silenceStartMs: number | null = null;
  private breathEmittedForPause = false;
  private recentPoints: Array<{ t: number; cents: number }> = [];

  constructor(options: PhraseAnalyzerOptions) {
    this.saHz = options.saHz;
    this.preset = options.preset;
    this.noiseFloorDb = options.noiseFloorDb;
    this.loudLevelDb = Math.max(
      options.loudLevelDb,
      options.noiseFloorDb + AUDIO_CONFIG.calibration.minDynamicRangeDb,
    );
    this.voice = options.voice ?? 0;
  }

  processFrame(frame: VoiceFrame): StrokeEvent[] {
    const out: StrokeEvent[] = [];
    const { start, sustain } = AUDIO_CONFIG.confidenceHysteresis;
    const threshold = this.isVoiced ? sustain : start;
    const voiced = frame.f0 !== null && frame.confidence >= threshold;
    this.isVoiced = voiced;

    if (voiced && frame.f0 !== null) {
      this.silenceStartMs = null;
      this.breathEmittedForPause = false;

      if (!this.phraseActive) {
        this.phraseActive = true;
        this.recentPoints = [];
        out.push({ type: 'phraseStart', t: frame.t, voice: this.voice });
      }

      const cents = hzToCents(frame.f0, this.saHz);
      const db = rmsToDb(frame.rms);
      if (db > this.loudLevelDb) {
        this.loudLevelDb = db;
      }
      const rangeDb = Math.max(
        this.loudLevelDb - this.noiseFloorDb,
        AUDIO_CONFIG.calibration.minDynamicRangeDb,
      );
      const energy = clamp01((db - this.noiseFloorDb) / rangeDb);

      const [minCentroid, maxCentroid] = this.preset.brightnessCentroidRangeHz;
      const logMin = Math.log(minCentroid);
      const logMax = Math.log(maxCentroid);
      const logVal = Math.log(Math.max(frame.centroid, 1));
      const brightness = clamp01((logVal - logMin) / (logMax - logMin));

      const [minFlat, maxFlat] = AUDIO_CONFIG.breathinessFlatnessRange;
      const breathiness = clamp01(
        (frame.flatness - minFlat) / (maxFlat - minFlat),
      );

      this.detectLeap(frame.t, cents, out);

      out.push({
        type: 'point',
        t: frame.t,
        voice: this.voice,
        cents,
        energy,
        brightness,
        breathiness,
      });

      return out;
    }

    if (this.phraseActive) {
      if (this.silenceStartMs === null) {
        this.silenceStartMs = frame.t;
      }
      const silenceDuration = frame.t - this.silenceStartMs;
      if (silenceDuration >= AUDIO_CONFIG.events.phraseEndMs) {
        out.push({ type: 'phraseEnd', t: frame.t, voice: this.voice });
        this.phraseActive = false;
        this.silenceStartMs = null;
        this.breathEmittedForPause = false;
        this.recentPoints = [];
      } else if (
        silenceDuration >= AUDIO_CONFIG.events.breathPauseMs &&
        !this.breathEmittedForPause
      ) {
        out.push({ type: 'breath', t: frame.t, voice: this.voice });
        this.breathEmittedForPause = true;
      }
    }

    return out;
  }

  flush(t: number): StrokeEvent[] {
    if (!this.phraseActive) {
      return [];
    }
    this.phraseActive = false;
    this.isVoiced = false;
    this.silenceStartMs = null;
    this.breathEmittedForPause = false;
    this.recentPoints = [];
    return [{ type: 'phraseEnd', t, voice: this.voice }];
  }

  private detectLeap(t: number, cents: number, out: StrokeEvent[]): void {
    const cutoff = t - AUDIO_CONFIG.events.leapWindowMs;
    this.recentPoints = this.recentPoints.filter((p) => p.t >= cutoff);

    for (const prev of this.recentPoints) {
      if (Math.abs(cents - prev.cents) >= AUDIO_CONFIG.events.leapCents) {
        out.push({
          type: 'leap',
          t,
          voice: this.voice,
          fromCents: prev.cents,
          toCents: cents,
        });
        this.recentPoints = [{ t, cents }];
        return;
      }
    }

    this.recentPoints.push({ t, cents });
  }
}
