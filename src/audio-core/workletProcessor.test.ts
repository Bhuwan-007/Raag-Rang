import { describe, expect, it } from 'vitest';
import { AUDIO_CONFIG, computeWindowSize } from '../config/audio';
import { VOICE_PRESET } from '../config/presets';
import type { VoiceFrame } from '../contracts';
import { WorkletFrameProcessor } from './workletProcessor';

function centsError(measuredHz: number, targetHz: number): number {
  return Math.abs(1200 * Math.log2(measuredHz / targetHz));
}

describe('WorkletFrameProcessor', () => {
  it('reads the ring buffer in chronological time order with no seam', () => {
    const windowSize = 16;
    const processor = new WorkletFrameProcessor({
      sampleRate: 48000,
      minHz: 70,
      maxHz: 1100,
      windowSize,
      hopSize: 4,
    });

    // Feed 25 samples (wraps around 16-sample ring buffer)
    const block = new Float32Array(25);
    for (let i = 0; i < 25; i++) {
      block[i] = i;
    }
    processor.pushBlock(block, 0);

    const contiguous = processor.readContiguousWindow();
    const expected = Array.from({ length: windowSize }, (_, i) => i + (25 - windowSize));
    expect(Array.from(contiguous)).toEqual(expected);
  });

  for (const sampleRate of [44100, 48000, 96000]) {
    it(`tracks 220 Hz sine in 128-sample blocks within 10 cents and >0.75 confidence at ${sampleRate} Hz`, () => {
      const windowSize = computeWindowSize(sampleRate);
      const hopSize = Math.max(
        AUDIO_CONFIG.minHopSamples,
        Math.floor(windowSize / AUDIO_CONFIG.hopDivisor),
      );
      const processor = new WorkletFrameProcessor({
        sampleRate,
        minHz: VOICE_PRESET.pitchRangeHz[0],
        maxHz: VOICE_PRESET.pitchRangeHz[1],
        windowSize,
        hopSize,
      });

      const targetHz = 220;
      const amplitude = 0.5;
      const blockSize = 128;
      // Feed ~200 ms of audio in 128-sample blocks
      const totalSamples = Math.ceil(sampleRate * 0.2);
      const frames: VoiceFrame[] = [];

      let sampleIndex = 0;
      while (sampleIndex < totalSamples) {
        const block = new Float32Array(blockSize);
        for (let i = 0; i < blockSize; i++) {
          block[i] =
            amplitude *
            Math.sin((2 * Math.PI * targetHz * (sampleIndex + i)) / sampleRate);
        }
        const blockTimeSec = sampleIndex / sampleRate;
        frames.push(...processor.pushBlock(block, blockTimeSec));
        sampleIndex += blockSize;
      }

      expect(frames.length).toBeGreaterThan(2);
      for (const frame of frames) {
        expect(frame.sampleRate).toBe(sampleRate);
        expect(frame.windowSize).toBe(windowSize);
        expect(frame.gateOpen).toBe(true);
        expect(frame.peak).toBeCloseTo(amplitude, 2);
        expect(frame.rms).toBeCloseTo(amplitude * Math.SQRT1_2, 2);
        expect(frame.f0).not.toBeNull();
        expect(frame.confidence).toBeGreaterThan(0.75);
        expect(centsError(frame.f0!, targetHz)).toBeLessThan(10);
      }
    });
  }
});
