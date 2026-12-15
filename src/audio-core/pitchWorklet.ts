import { WorkletFrameProcessor } from './workletProcessor';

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
  private readonly processor: WorkletFrameProcessor;
  private monoMix: Float32Array | null = null;

  constructor(options?: AudioWorkletNodeOptions) {
    super(options);
    const opts = (options?.processorOptions ?? {}) as Partial<PitchWorkletOptions>;
    this.processor = new WorkletFrameProcessor({
      sampleRate,
      minHz: opts.minHz ?? 70,
      maxHz: opts.maxHz ?? 1100,
      windowSize: opts.windowSize ?? 2048,
      hopSize: opts.hopSize ?? 512,
    });
  }

  override process(inputs: Float32Array[][]): boolean {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }

    const channelCount = input.length;
    const firstChannel = input[0];
    if (!firstChannel || firstChannel.length === 0) {
      return true;
    }

    let mono: Float32Array;
    if (channelCount === 1) {
      mono = firstChannel;
    } else {
      const blockLength = firstChannel.length;
      if (!this.monoMix || this.monoMix.length !== blockLength) {
        this.monoMix = new Float32Array(blockLength);
      }
      this.monoMix.fill(0);
      for (let c = 0; c < channelCount; c++) {
        const ch = input[c];
        if (!ch) continue;
        for (let i = 0; i < blockLength; i++) {
          this.monoMix[i] = (this.monoMix[i] ?? 0) + (ch[i] ?? 0);
        }
      }
      const scale = 1 / channelCount;
      for (let i = 0; i < blockLength; i++) {
        this.monoMix[i] = (this.monoMix[i] ?? 0) * scale;
      }
      mono = this.monoMix;
    }

    const frames = this.processor.pushBlock(mono, currentTime);
    for (const frame of frames) {
      frame.workletChannels = channelCount;
      this.port.postMessage(frame);
    }

    return true;
  }
}

registerProcessor('raag-rang-pitch-processor', PitchProcessor);
