import type { InputPreset } from '../contracts';

export const VOICE_PRESET: InputPreset = {
  id: 'voice',
  pitchRangeHz: [70, 1100],
  highPassHz: 70,
  brightnessCentroidRangeHz: [500, 3000],
  tensionWeights: {
    jitter: 0.5,
    brightness: 0.3,
    register: 0.2,
  },
};
