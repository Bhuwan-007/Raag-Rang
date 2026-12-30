/**
 * Raag matcher thresholds and timing (ARCHITECTURE.md).
 */
export const RAAG_CONFIG = {
  /** Minimum voiced seconds before attempting a raag match. */
  minVoicedSec: 20,
  /** Minimum score (0..1) required to report a match instead of Free Flow. */
  minScore: 0.6,
  /** Minimum lead over the second-best raag score. */
  minMargin: 0.08,
  /** Interval in ms between raag evaluation updates (1 to 2 seconds). */
  updateIntervalMs: 1500,
  /** Rolling dwell window in ms. */
  rollingWindowMs: 30000,
  /** Max dwell contribution per point step in seconds. */
  maxStepSec: 0.25,
  /** Blend between session histogram and rolling histogram. */
  sessionBlend: 0.5,
  /** Scoring weights. */
  scoring: {
    profileWeight: 0.65,
    inRaagWeight: 0.2,
    transitionWeight: 0.15,
    outOfRaagPenalty: 1.5,
  },
} as const;
