import { AUDIO_CONFIG } from '../config/audio';

export type NoiseGateConfig = {
  initialFloorRms: number;
  minFloorRms: number;
  openMultiplier: number;
  floorDecayAlpha: number;
  floorRiseAlpha: number;
  activeFreezeMultiplier: number;
};

/**
 * Tracks ambient noise floor RMS and decides whether a frame is above the gate.
 */
export class AdaptiveNoiseGate {
  private floorRms: number;
  private readonly config: NoiseGateConfig;

  constructor(config: NoiseGateConfig = AUDIO_CONFIG.noiseGate) {
    this.config = config;
    this.floorRms = Math.max(config.minFloorRms, config.initialFloorRms);
  }

  get currentFloorRms(): number {
    return this.floorRms;
  }

  /**
   * Updates the noise floor estimate and returns true if the gate is open for `rms`.
   */
  process(rms: number): boolean {
    if (rms < this.floorRms) {
      this.floorRms = Math.max(
        this.config.minFloorRms,
        this.floorRms + this.config.floorDecayAlpha * (rms - this.floorRms),
      );
    } else if (rms < this.floorRms * this.config.activeFreezeMultiplier) {
      this.floorRms = Math.max(
        this.config.minFloorRms,
        this.floorRms + this.config.floorRiseAlpha * (rms - this.floorRms),
      );
    }

    const threshold = Math.max(
      this.config.minFloorRms,
      this.floorRms * this.config.openMultiplier,
    );
    return rms >= threshold;
  }
}
