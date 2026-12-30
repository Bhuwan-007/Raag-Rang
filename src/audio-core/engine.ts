import { AUDIO_CONFIG, computeWindowSize } from '../config/audio';
import type {
  AudioEngine,
  InputPreset,
  StrokeEvent,
  Unsubscribe,
  VoiceFrame,
} from '../contracts';
import { PhraseAnalyzer } from './analyzer';
import {
  calibrateFromFrames,
  hzToCents,
  manualCalibration,
  type CalibrationResult,
} from './calibration';
import { EventLog } from './eventLog';
import { RaagMatcher } from './raagMatcher';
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

export type CalibrationMode = 'hold' | 'plucks';

export type MicDiagnostics = {
  trackLabel: string;
  trackMuted: boolean;
  trackReadyState: MediaStreamTrackState | 'none';
  settings: {
    channelCount: number | undefined;
    sampleRate: number | undefined;
    deviceId: string | undefined;
  };
  appliedConstraints: MediaTrackConstraints;
  filterType: BiquadFilterType;
  filterFrequencyHz: number;
  contextSampleRate: number;
};

export class WebAudioEngine implements AudioEngine {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highPassNode: BiquadFilterNode | null = null;
  private preFilterAnalyser: AnalyserNode | null = null;
  private postFilterAnalyser: AnalyserNode | null = null;
  private preFilterBuffer: Float32Array<ArrayBuffer> | null = null;
  private postFilterBuffer: Float32Array<ArrayBuffer> | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private diagnostics: MicDiagnostics | null = null;

  private activePreset: InputPreset | null = null;
  private saHz: number | null = null;
  private analyzer: PhraseAnalyzer | null = null;
  private raagMatcher = new RaagMatcher();
  private lastFrameT = 0;
  private readonly eventLog = new EventLog();
  private recentAmbientFrames: VoiceFrame[] = [];
  private calibrationCollector: ((frame: VoiceFrame) => void) | null = null;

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

      const preAnalyser = ctx.createAnalyser();
      preAnalyser.fftSize = 2048;
      const postAnalyser = ctx.createAnalyser();
      postAnalyser.fftSize = 2048;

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
        this.handleFrame(event.data);
      };

      source.connect(preAnalyser);
      source.connect(highPass);
      highPass.connect(postAnalyser);
      highPass.connect(worklet);

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const track = stream.getAudioTracks()[0];
      const settings = track?.getSettings();
      const diagnostics: MicDiagnostics = {
        trackLabel: track?.label ?? '',
        trackMuted: track?.muted ?? false,
        trackReadyState: track?.readyState ?? 'none',
        settings: {
          channelCount: settings?.channelCount,
          sampleRate: settings?.sampleRate,
          deviceId: settings?.deviceId,
        },
        appliedConstraints: track?.getConstraints() ?? {},
        filterType: highPass.type,
        filterFrequencyHz: highPass.frequency.value,
        contextSampleRate: ctx.sampleRate,
      };
      console.info('[Raag Rang audio diagnostics]', diagnostics);

      this.audioContext = ctx;
      this.mediaStream = stream;
      this.sourceNode = source;
      this.highPassNode = highPass;
      this.preFilterAnalyser = preAnalyser;
      this.postFilterAnalyser = postAnalyser;
      this.preFilterBuffer = new Float32Array(preAnalyser.fftSize);
      this.postFilterBuffer = new Float32Array(postAnalyser.fftSize);
      this.workletNode = worklet;
      this.diagnostics = diagnostics;
      this.activePreset = preset;
      this.recentAmbientFrames = [];
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      await ctx.close().catch(() => {});
      throw err;
    }
  }

  stop(): void {
    if (this.analyzer) {
      const flushed = this.analyzer.flush(this.lastFrameT);
      this.emitEvents(flushed);
    }
    this.calibrationCollector = null;

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.postFilterAnalyser) {
      this.postFilterAnalyser.disconnect();
      this.postFilterAnalyser = null;
    }
    if (this.preFilterAnalyser) {
      this.preFilterAnalyser.disconnect();
      this.preFilterAnalyser = null;
    }
    this.preFilterBuffer = null;
    this.postFilterBuffer = null;
    this.diagnostics = null;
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

  async calibrate(mode: CalibrationMode = 'hold'): Promise<number> {
    if (!this.audioContext || !this.activePreset) {
      throw new Error('Start the microphone before calibrating Sa.');
    }

    const durationMs =
      mode === 'plucks'
        ? AUDIO_CONFIG.calibration.pluckDurationMs
        : AUDIO_CONFIG.calibration.holdDurationMs;

    const captured: VoiceFrame[] = [];
    const silenceSnapshot = [...this.recentAmbientFrames];

    await new Promise<void>((resolve) => {
      this.calibrationCollector = (frame) => {
        captured.push(frame);
      };
      setTimeout(() => {
        this.calibrationCollector = null;
        resolve();
      }, durationMs);
    });

    const unvoicedDuringCal = captured.filter((f) => f.f0 === null);
    const silenceFrames =
      silenceSnapshot.length > 0 ? silenceSnapshot : unvoicedDuringCal;

    const result = calibrateFromFrames(captured, silenceFrames);
    this.applyCalibration(result);
    return result.saHz;
  }

  setManualSa(saHz: number): CalibrationResult {
    const result = manualCalibration(saHz, this.recentAmbientFrames);
    this.applyCalibration(result);
    return result;
  }

  getSaHz(): number | null {
    return this.saHz;
  }

  getDiagnostics(): MicDiagnostics | null {
    return this.diagnostics;
  }

  readAnalyserPeaks(): { preFilterPeak: number; postFilterPeak: number } {
    const preFilterPeak = readPeakFromAnalyser(
      this.preFilterAnalyser,
      this.preFilterBuffer,
    );
    const postFilterPeak = readPeakFromAnalyser(
      this.postFilterAnalyser,
      this.postFilterBuffer,
    );
    return { preFilterPeak, postFilterPeak };
  }

  getEventLog(): EventLog {
    return this.eventLog;
  }

  getRaagNames(): string[] {
    return this.raagMatcher.getRaagNames();
  }

  setManualRaag(raagName: string | null): void {
    this.raagMatcher.setManualRaag(raagName);
    const result = this.raagMatcher.evaluate();
    this.emitEvents([
      {
        type: 'raag',
        t: this.lastFrameT,
        voice: 0,
        status: result.status,
        raag: result.raag,
        confidence: result.confidence,
      },
    ]);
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

  private applyCalibration(result: CalibrationResult): void {
    this.saHz = result.saHz;
    const manual = this.raagMatcher.getManualRaag();
    this.raagMatcher = new RaagMatcher();
    this.raagMatcher.setManualRaag(manual);
    if (this.activePreset) {
      this.analyzer = new PhraseAnalyzer({
        saHz: result.saHz,
        preset: this.activePreset,
        noiseFloorDb: result.noiseFloorDb,
        loudLevelDb: result.loudLevelDb,
      });
    }
  }

  private handleFrame(rawFrame: VoiceFrame): void {
    this.lastFrameT = rawFrame.t;
    const frame: VoiceFrame =
      this.saHz !== null && rawFrame.f0 !== null
        ? { ...rawFrame, cents: hzToCents(rawFrame.f0, this.saHz) }
        : rawFrame;

    if (frame.f0 === null) {
      this.recentAmbientFrames.push(frame);
      const cutoff = frame.t - AUDIO_CONFIG.calibration.silenceFloorMs;
      while (
        this.recentAmbientFrames.length > 0 &&
        (this.recentAmbientFrames[0]?.t ?? 0) < cutoff
      ) {
        this.recentAmbientFrames.shift();
      }
    }

    this.calibrationCollector?.(frame);

    for (const listener of this.frameListeners) {
      listener(frame);
    }

    if (this.analyzer) {
      const events = this.analyzer.processFrame(frame);
      for (const event of events) {
        if (event.type === 'point') {
          this.raagMatcher.pushPoint(event.t, event.cents);
        } else if (event.type === 'phraseEnd' || event.type === 'breath') {
          this.raagMatcher.onPhraseBreak();
        }
      }
      const raagEvent = this.raagMatcher.maybeEmit(frame.t, 0);
      if (raagEvent) {
        events.push(raagEvent);
      }
      this.emitEvents(events);
    }
  }

  private emitEvents(events: readonly StrokeEvent[]): void {
    if (events.length === 0) {
      return;
    }
    this.eventLog.recordAll(events);
    for (const event of events) {
      for (const listener of this.eventListeners) {
        listener(event);
      }
    }
  }
}

function readPeakFromAnalyser(
  analyser: AnalyserNode | null,
  buffer: Float32Array<ArrayBuffer> | null,
): number {
  if (!analyser || !buffer) {
    return 0;
  }
  analyser.getFloatTimeDomainData(buffer);
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) {
    const abs = Math.abs(buffer[i] ?? 0);
    if (abs > peak) {
      peak = abs;
    }
  }
  return peak;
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
