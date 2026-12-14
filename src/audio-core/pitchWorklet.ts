import { AUDIO_CONFIG } from '../config/audio';
import type { VoiceFrame } from '../contracts';
import { computeRms, computeSpectralFeatures } from './features';
import { AdaptiveNoiseGate } from './noiseGate';
import { detectPitchYin } from './pitch';

declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: AudioWorkletNodeOptions);
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean;
}

declare function registerProcessor(
  name: string,
  processorCtor: new (options?: AudioWorkletNodeOptions) => AudioWorkletProcessor,
): void;

declare const sampleRate: number;
declare const currentTime: number;

export type PitchWorkletOptions = {
  minHz: number;
  maxHz: number;
  windowSize: number;
  hopSize: number;
};

class PitchProcessor extends AudioWorkletProcessor {
  private readonly minHz: number;
  private readonly maxHz: number;
  private readonly windowSize: number;
  private readonly hopSize: number;
  private readonly ring: Float32Array;
  private readonly analysisBuffer: Float32Array;
  private readonly noiseGate = new AdaptiveNoiseGate();

  private writeIndex = 0;
  private samplesSinceLastHop = 0;
  private totalSamples = 0;
  private startTimeSec: number | null = null;

  constructor(options?: AudioWorkletNodeOptions) {
    super(options);
    const opts = (options?.processorOptions ?? {}) as Partial<PitchWorkletOptions>;
    this.minHz = opts.minHz ?? 70;
    this.maxHz = opts.maxHz ?? 1100;
    this.windowSize = opts.windowSize ?? 2048;
    this.hopSize = opts.hopSize ?? 512;
    this.ring = new Float32Array(this.windowSize);
    this.analysisBuffer = new Float32Array(this.windowSize);
  }

  override process(inputs: Float32Array[][]): boolean {
    const input = inputs[0];
    const channel = input?.[0];
    if (!channel || channel.length === 0) {
      return true;
    }

    if (this.startTimeSec === null) {
      this.startTimeSec = currentTime;
    }

    for (let i = 0; i < channel.length; i++) {
      this.ring[this.writeIndex] = channel[i] ?? 0;
      this.writeIndex = (this.writeIndex + 1) % this.windowSize;
      this.totalSamples++;
      this.samplesSinceLastHop++;

      if (
        this.totalSamples >= this.windowSize &&
        this.samplesSinceLastHop >= this.hopSize
      ) {
        this.samplesSinceLastHop = 0;
        this.analyzeAndPost();
      }
    }

    return true;
  }

  private analyzeAndPost(): void {
    const tailLen = this.windowSize - this.writeIndex;
    this.analysisBuffer.set(this.ring.subarray(this.writeIndex), 0);
    if (this.writeIndex > 0) {
      this.analysisBuffer.set(this.ring.subarray(0, this.writeIndex), tailLen);
    }

    const rms = computeRms(this.analysisBuffer);
    const gateOpen = this.noiseGate.process(rms);
    const { centroid, flatness } = computeSpectralFeatures(
      this.analysisBuffer,
      sampleRate,
    );

    let f0: number | null = null;
    let confidence = 0;

    if (gateOpen && rms >= AUDIO_CONFIG.minSignalRms) {
      const pitch = detectPitchYin(
        this.analysisBuffer,
        sampleRate,
        this.minHz,
        this.maxHz,
      );
      f0 = pitch.f0;
      confidence = pitch.confidence;
    }

    const t = Math.max(0, (currentTime - (this.startTimeSec ?? currentTime)) * 1000);
    const frame: VoiceFrame = {
      t,
      f0,
      cents: null,
      confidence,
      rms,
      centroid,
      flatness,
    };
    this.port.postMessage(frame);
  }
}

registerProcessor('raag-rang-pitch-processor', PitchProcessor);
