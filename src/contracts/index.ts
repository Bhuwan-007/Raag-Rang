/**
 * Shared types and interfaces between audio-core, renderer, and app.
 */

export type VoiceFrame = {
  t: number; // ms since session start
  f0: number | null; // Hz, null when unvoiced
  cents: number | null; // relative to Sa
  confidence: number; // 0..1
  rms: number;
  centroid: number;
  flatness: number;
  sampleRate?: number;
  windowSize?: number;
  gateOpen?: boolean;
  peak?: number;
  workletChannels?: number;
};

export type GestureKind =
  | 'meend'
  | 'harkat'
  | 'vibrato'
  | 'wideVibrato'
  | 'gamak';

export type RaagStatus = 'listening' | 'matched' | 'freeFlow';

export type StrokeEvent =
  | { type: 'phraseStart'; t: number; voice: 0 | 1 }
  | {
      type: 'point';
      t: number;
      voice: 0 | 1;
      cents: number;
      energy: number;
      brightness: number;
      breathiness: number;
    }
  | {
      type: 'gesture';
      t: number;
      voice: 0 | 1;
      kind: GestureKind;
      strength: number;
    }
  | { type: 'affect'; t: number; voice: 0 | 1; arousal: number; tension: number }
  | { type: 'breath'; t: number; voice: 0 | 1 }
  | { type: 'leap'; t: number; voice: 0 | 1; fromCents: number; toCents: number }
  | {
      type: 'raag';
      t: number;
      voice: 0 | 1;
      status: RaagStatus;
      raag: string | null;
      confidence: number;
    }
  | { type: 'phraseEnd'; t: number; voice: 0 | 1 };

export type InputPresetId = 'voice';

export type InputPreset = {
  id: InputPresetId;
  pitchRangeHz: readonly [number, number];
  highPassHz: number;
  brightnessCentroidRangeHz: readonly [number, number];
  tensionWeights: {
    jitter: number;
    brightness: number;
    register: number;
  };
};

export type Unsubscribe = () => void;

export interface AudioEngine {
  start(preset: InputPreset): Promise<void>;
  stop(): void;
  calibrate(): Promise<number>;
  onEvent(callback: (event: StrokeEvent) => void): Unsubscribe;
  onFrame(callback: (frame: VoiceFrame) => void): Unsubscribe;
}

export interface Renderer {
  init(canvas: HTMLCanvasElement, seed: number): void;
  push(event: StrokeEvent): void;
  tick(t: number): void;
  clear(): void;
  exportPNG(): Promise<Blob>;
}
