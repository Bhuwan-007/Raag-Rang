import { AUDIO_CONFIG } from '../config/audio';
import type { VoiceFrame } from '../contracts';
import { computePeak, computeRms, computeSpectralFeatures } from './features';
import { AdaptiveNoiseGate } from './noiseGate';
import { detectPitchYin } from './pitch';

export type WorkletProcessorConfig = {
  sampleRate: number;
  minHz: number;
  maxHz: number;
  windowSize: number;
  hopSize: number;
};

/**
 * Plain, testable ring-buffer and per-block audio analyzer used by PitchProcessor.
 */
export class WorkletFrameProcessor {
  private readonly sampleRate: number;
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

  constructor(config: WorkletProcessorConfig) {
    this.sampleRate = config.sampleRate;
    this.minHz = config.minHz;
    this.maxHz = config.maxHz;
    this.windowSize = config.windowSize;
    this.hopSize = config.hopSize;
    this.ring = new Float32Array(this.windowSize);
    this.analysisBuffer = new Float32Array(this.windowSize);
  }

  /**
   * Feeds a block of mono samples (e.g. 128 samples from AudioWorkletProcessor)
   * and returns any VoiceFrames produced on hop boundaries.
   */
  pushBlock(block: Float32Array, blockTimeSec: number): VoiceFrame[] {
    if (block.length === 0) {
      return [];
    }
    if (this.startTimeSec === null) {
      this.startTimeSec = blockTimeSec;
    }

    const frames: VoiceFrame[] = [];
    for (let i = 0; i < block.length; i++) {
      this.ring[this.writeIndex] = block[i] ?? 0;
      this.writeIndex = (this.writeIndex + 1) % this.windowSize;
      this.totalSamples++;
      this.samplesSinceLastHop++;

      if (
        this.totalSamples >= this.windowSize &&
        this.samplesSinceLastHop >= this.hopSize
      ) {
        this.samplesSinceLastHop = 0;
        const sampleOffsetSec = (i + 1) / this.sampleRate;
        const tMs = Math.max(
          0,
          (blockTimeSec + sampleOffsetSec - this.startTimeSec) * 1000,
        );
        frames.push(this.analyzeCurrentWindow(tMs));
      }
    }

    return frames;
  }

  /**
   * Copies the ring buffer in chronological order (oldest -> newest) with no seam.
   */
  readContiguousWindow(): Float32Array {
    const tailLen = this.windowSize - this.writeIndex;
    this.analysisBuffer.set(this.ring.subarray(this.writeIndex), 0);
    if (this.writeIndex > 0) {
      this.analysisBuffer.set(this.ring.subarray(0, this.writeIndex), tailLen);
    }
    return this.analysisBuffer;
  }

  private analyzeCurrentWindow(t: number): VoiceFrame {
    const window = this.readContiguousWindow();

    const rms = computeRms(window);
    const peak = computePeak(window);
    const gateOpen = this.noiseGate.process(rms);
    const { centroid, flatness } = computeSpectralFeatures(
      window,
      this.sampleRate,
    );

    let f0: number | null = null;
    let confidence = 0;

    if (gateOpen && rms >= AUDIO_CONFIG.minSignalRms) {
      const pitch = detectPitchYin(
        window,
        this.sampleRate,
        this.minHz,
        this.maxHz,
      );
      f0 = pitch.f0;
      confidence = pitch.confidence;
    }

    return {
      t,
      f0,
      cents: null,
      confidence,
      rms,
      centroid,
      flatness,
      sampleRate: this.sampleRate,
      windowSize: this.windowSize,
      gateOpen,
      peak,
    };
  }
}
