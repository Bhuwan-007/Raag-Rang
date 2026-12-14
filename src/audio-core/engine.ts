import { AUDIO_CONFIG, computeWindowSize } from '../config/audio';
import type {
  AudioEngine,
  InputPreset,
  StrokeEvent,
  Unsubscribe,
  VoiceFrame,
} from '../contracts';
import pitchWorkletUrl from './pitchWorklet.ts?worker&url';
import type { PitchWorkletOptions } from './pitchWorklet';

export type AudioEngineErrorCode =
  | 'unsupported'
  | 'mic-denied'
  | 'no-mic'
  | 'mic-error';

export class AudioEngineError extends Error {
  readonly code: AudioEngineErrorCode;

  constructor(code: AudioEngineErrorCode, message: string) {
    super(message);
    this.name = 'AudioEngineError';
    this.code = code;
  }
}

export class WebAudioEngine implements AudioEngine {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highPassNode: BiquadFilterNode | null = null;
  private workletNode: AudioWorkletNode | null = null;

  private readonly frameListeners = new Set<(frame: VoiceFrame) => void>();
  private readonly eventListeners = new Set<(event: StrokeEvent) => void>();

  async start(preset: InputPreset): Promise<void> {
    this.stop();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof AudioContext === 'undefined' ||
      typeof AudioWorkletNode === 'undefined'
    ) {
      throw new AudioEngineError(
        'unsupported',
        'This browser does not support live microphone pitch capture.',
      );
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      throw classifyMicError(err);
    }

    const ctx = new AudioContext();
    try {
      await ctx.audioWorklet.addModule(pitchWorkletUrl);

      const source = ctx.createMediaStreamSource(stream);
      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = preset.highPassHz;
      highPass.Q.value = Math.SQRT1_2;

      const windowSize = computeWindowSize(ctx.sampleRate);
      const hopSize = Math.max(
        AUDIO_CONFIG.minHopSamples,
        Math.floor(windowSize / AUDIO_CONFIG.hopDivisor),
      );
      const processorOptions: PitchWorkletOptions = {
        minHz: preset.pitchRangeHz[0],
        maxHz: preset.pitchRangeHz[1],
        windowSize,
        hopSize,
      };

      const worklet = new AudioWorkletNode(ctx, 'raag-rang-pitch-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        processorOptions,
      });

      worklet.port.onmessage = (event: MessageEvent<VoiceFrame>) => {
        const frame = event.data;
        for (const listener of this.frameListeners) {
          listener(frame);
        }
      };

      source.connect(highPass);
      highPass.connect(worklet);

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      this.audioContext = ctx;
      this.mediaStream = stream;
      this.sourceNode = source;
      this.highPassNode = highPass;
      this.workletNode = worklet;
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      await ctx.close().catch(() => {});
      throw err;
    }
  }

  stop(): void {
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.highPassNode) {
      this.highPassNode.disconnect();
      this.highPassNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      void this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
  }

  async calibrate(): Promise<number> {
    throw new Error('Calibration is implemented in Phase 2.');
  }

  onEvent(callback: (event: StrokeEvent) => void): Unsubscribe {
    this.eventListeners.add(callback);
    return () => {
      this.eventListeners.delete(callback);
    };
  }

  onFrame(callback: (frame: VoiceFrame) => void): Unsubscribe {
    this.frameListeners.add(callback);
    return () => {
      this.frameListeners.delete(callback);
    };
  }
}

function classifyMicError(err: unknown): AudioEngineError {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return new AudioEngineError(
        'mic-denied',
        'Microphone access was not granted. Allow microphone permission in your browser settings to sing.',
      );
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return new AudioEngineError(
        'no-mic',
        'No microphone was found on this device.',
      );
    }
  }
  return new AudioEngineError(
    'mic-error',
    'Could not start the microphone. Check that another app is not using it.',
  );
}
