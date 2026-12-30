import { RAAG_CONFIG } from '../config/raag';
import rawDefinitions from '../config/raagDefinitions.json';
import type { RaagStatus, StrokeEvent } from '../contracts';

export type RaagDefinition = {
  name: string;
  thaat: string;
  swaras: number[];
  weights: number[];
  vadi: number;
  samvadi: number;
  characteristicTransitions: number[][];
  source: string;
};

export type RaagMatchResult = {
  status: RaagStatus;
  raag: string | null;
  confidence: number;
};

type RollingEntry = {
  t: number;
  swara: number;
  dtSec: number;
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function centsToSwara(cents: number): number {
  return ((Math.round(cents / 100) % 12) + 12) % 12;
}

function normalize12(arr: readonly number[]): number[] {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += arr[i] ?? 0;
  }
  if (sum <= 0) {
    return new Array<number>(12).fill(0);
  }
  return Array.from({ length: 12 }, (_, i) => (arr[i] ?? 0) / sum);
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < 12; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export class RaagMatcher {
  private readonly definitions: readonly RaagDefinition[];
  private readonly swaraSets: ReadonlyMap<string, ReadonlySet<number>>;
  private readonly transitionSets: ReadonlyMap<string, ReadonlySet<string>>;

  private readonly sessionDwell = new Float64Array(12);
  private readonly rollingDwell = new Float64Array(12);
  private readonly rollingEntries: RollingEntry[] = [];
  private readonly transitions = new Map<string, number>();

  private totalVoicedSec = 0;
  private lastPointT: number | null = null;
  private lastSwara: number | null = null;
  private lastEmitT: number | null = null;
  private manualRaag: string | null = null;

  constructor(
    definitions: readonly RaagDefinition[] = rawDefinitions.raags,
  ) {
    this.definitions = definitions;
    const swaraMap = new Map<string, ReadonlySet<number>>();
    const transMap = new Map<string, ReadonlySet<string>>();
    for (const def of definitions) {
      swaraMap.set(def.name, new Set(def.swaras));
      const tSet = new Set<string>();
      for (const pair of def.characteristicTransitions) {
        if (pair.length >= 2) {
          tSet.add(`${pair[0]}->${pair[1]}`);
        }
      }
      transMap.set(def.name, tSet);
    }
    this.swaraSets = swaraMap;
    this.transitionSets = transMap;
  }

  getRaagNames(): string[] {
    return this.definitions.map((d) => d.name);
  }

  setManualRaag(raagName: string | null): void {
    this.manualRaag = raagName;
  }

  getManualRaag(): string | null {
    return this.manualRaag;
  }

  getTotalVoicedSec(): number {
    return this.totalVoicedSec;
  }

  onPhraseBreak(): void {
    this.lastPointT = null;
    this.lastSwara = null;
  }

  pushPoint(t: number, cents: number): void {
    const swara = centsToSwara(cents);
    const dtSec =
      this.lastPointT !== null
        ? Math.min(
            Math.max(0, (t - this.lastPointT) / 1000),
            RAAG_CONFIG.maxStepSec,
          )
        : 0.02;

    this.totalVoicedSec += dtSec;
    this.sessionDwell[swara] = (this.sessionDwell[swara] ?? 0) + dtSec;

    this.rollingEntries.push({ t, swara, dtSec });
    this.rollingDwell[swara] = (this.rollingDwell[swara] ?? 0) + dtSec;

    const cutoff = t - RAAG_CONFIG.rollingWindowMs;
    while (
      this.rollingEntries.length > 0 &&
      (this.rollingEntries[0]?.t ?? 0) < cutoff
    ) {
      const removed = this.rollingEntries.shift();
      if (removed) {
        this.rollingDwell[removed.swara] = Math.max(
          0,
          (this.rollingDwell[removed.swara] ?? 0) - removed.dtSec,
        );
      }
    }

    if (this.lastSwara !== null && this.lastSwara !== swara) {
      const key = `${this.lastSwara}->${swara}`;
      this.transitions.set(key, (this.transitions.get(key) ?? 0) + 1);
    }

    this.lastPointT = t;
    this.lastSwara = swara;
  }

  evaluate(): RaagMatchResult {
    if (this.manualRaag !== null) {
      return { status: 'matched', raag: this.manualRaag, confidence: 1 };
    }

    if (this.totalVoicedSec < RAAG_CONFIG.minVoicedSec) {
      return { status: 'listening', raag: null, confidence: 0 };
    }

    const sessionNorm = normalize12(Array.from(this.sessionDwell));
    const rollingNorm = normalize12(Array.from(this.rollingDwell));
    const blend = RAAG_CONFIG.sessionBlend;
    const hist = Array.from(
      { length: 12 },
      (_, i) =>
        blend * (sessionNorm[i] ?? 0) + (1 - blend) * (rollingNorm[i] ?? 0),
    );

    const scored = this.definitions
      .map((def) => ({
        name: def.name,
        score: this.scoreDefinition(def, hist),
      }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    const second = scored[1];
    if (!best) {
      return { status: 'freeFlow', raag: null, confidence: 0 };
    }

    const margin = best.score - (second?.score ?? 0);
    if (
      best.score >= RAAG_CONFIG.minScore &&
      margin >= RAAG_CONFIG.minMargin
    ) {
      return { status: 'matched', raag: best.name, confidence: best.score };
    }

    return { status: 'freeFlow', raag: null, confidence: best.score };
  }

  maybeEmit(t: number, voice: 0 | 1 = 0): StrokeEvent | null {
    if (
      this.lastEmitT !== null &&
      t - this.lastEmitT < RAAG_CONFIG.updateIntervalMs
    ) {
      return null;
    }
    this.lastEmitT = t;
    const result = this.evaluate();
    return {
      type: 'raag',
      t,
      voice,
      status: result.status,
      raag: result.raag,
      confidence: result.confidence,
    };
  }

  private scoreDefinition(def: RaagDefinition, hist: readonly number[]): number {
    const swaraSet = this.swaraSets.get(def.name) ?? new Set<number>();
    const transSet = this.transitionSets.get(def.name) ?? new Set<string>();

    let inRaagRatio = 0;
    for (let i = 0; i < 12; i++) {
      if (swaraSet.has(i)) {
        inRaagRatio += hist[i] ?? 0;
      }
    }
    const outRatio = Math.max(0, 1 - inRaagRatio);
    const profileScore = cosineSimilarity(hist, def.weights);

    let totalTrans = 0;
    let transScoreSum = 0;
    for (const [key, count] of this.transitions.entries()) {
      const [fromStr, toStr] = key.split('->');
      const from = Number(fromStr);
      const to = Number(toStr);
      totalTrans += count;
      if (transSet.has(key)) {
        transScoreSum += count * 1.0;
      } else if (swaraSet.has(from) && swaraSet.has(to)) {
        transScoreSum += count * 0.5;
      }
    }
    const transitionScore = totalTrans > 0 ? transScoreSum / totalTrans : 1;

    const { profileWeight, inRaagWeight, transitionWeight, outOfRaagPenalty } =
      RAAG_CONFIG.scoring;

    const raw =
      profileWeight * profileScore +
      inRaagWeight * inRaagRatio +
      transitionWeight * transitionScore -
      outOfRaagPenalty * outRatio;

    return clamp01(raw);
  }
}
