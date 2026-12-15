import { VISUALS_CONFIG } from '../config/visuals';
import type { Renderer, StrokeEvent } from '../contracts';
import {
  applySoftEdge,
  catmullRomPoint,
  centsToTargetRadius,
  clamp,
  computeLeapAngleDeltaRad,
  computeOmegaRadPerSec,
  computeStampFeather,
  computeStrokeWidth,
  computeWetness,
  darkenHexColor,
  lowerOctaveDarkenFactor,
  phraseStartAngleRad,
  polarToCanvas,
  smoothRadius,
  type Point2D,
} from './geometry';
import { createSeededRng, type SeededRng } from './rng';

export type Stamp = {
  x: number;
  y: number;
  radius: number;
  feather: number;
  color: string;
};

export type StampSink = (stamp: Stamp) => void;

type VoiceMode = 'idle' | 'singing' | 'breath' | 'ending';

type VoiceState = {
  phraseIndex: number;
  mode: VoiceMode;
  r: number;
  theta: number;
  dir: 1 | -1;
  lastT: number;
  lastPointT: number | null;
  lastCents: number;
  voicedSeconds: number;
  currentWidth: number;
  widthScale: number;
  modeStartT: number;
  modeStartScale: number;
  vx: number;
  vy: number;
  pos: Point2D | null;
  splinePoints: Point2D[];
  lastStampedPos: Point2D | null;
  leapHoldUntilT: number;
};

function createInitialVoiceState(): VoiceState {
  return {
    phraseIndex: 0,
    mode: 'idle',
    r: 0,
    theta: 0,
    dir: 1,
    lastT: 0,
    lastPointT: null,
    lastCents: 0,
    voicedSeconds: 0,
    currentWidth: 0,
    widthScale: 1,
    modeStartT: 0,
    modeStartScale: 1,
    vx: 0,
    vy: 0,
    pos: null,
    splinePoints: [],
    lastStampedPos: null,
    leapHoldUntilT: -Infinity,
  };
}

/**
 * Pure event-time-driven 2D painting pipeline (testable without a DOM canvas).
 */
export class PaintPipeline {
  private readonly width: number;
  private readonly height: number;
  private readonly shortSideS: number;
  private readonly radiusR: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly inkColor: string;
  private readonly sink: StampSink;
  private rng: SeededRng;

  private readonly voices: [VoiceState, VoiceState] = [
    createInitialVoiceState(),
    createInitialVoiceState(),
  ];

  constructor(options: {
    width: number;
    height: number;
    seed: number;
    inkColor?: string;
    sink: StampSink;
  }) {
    this.width = options.width;
    this.height = options.height;
    this.shortSideS = Math.min(this.width, this.height);
    this.radiusR = this.shortSideS / 2;
    this.cx = this.width / 2;
    this.cy = this.height / 2;
    this.inkColor = options.inkColor ?? VISUALS_CONFIG.fallbackColors.ink;
    this.sink = options.sink;
    this.rng = createSeededRng(options.seed);
  }

  reset(seed: number): void {
    this.rng = createSeededRng(seed);
    this.voices[0] = createInitialVoiceState();
    this.voices[1] = createInitialVoiceState();
  }

  push(event: StrokeEvent): void {
    if (event.type === 'raag' || event.type === 'affect' || event.type === 'gesture') {
      return;
    }

    const v = this.voices[event.voice];

    if (event.type === 'phraseStart') {
      v.mode = 'singing';
      v.theta = phraseStartAngleRad(v.phraseIndex, event.voice);
      v.r = applySoftEdge(
        centsToTargetRadius(0, this.radiusR),
        this.radiusR,
      );
      v.dir = 1;
      v.lastT = event.t;
      v.lastPointT = null;
      v.lastCents = 0;
      v.voicedSeconds = 0;
      v.currentWidth = computeStrokeWidth(0.3, this.shortSideS);
      v.widthScale = 1;
      v.modeStartT = event.t;
      v.modeStartScale = 1;
      v.vx = 0;
      v.vy = 0;
      v.pos = null;
      v.splinePoints = [];
      v.lastStampedPos = null;
      v.leapHoldUntilT = -Infinity;
      return;
    }

    if (event.type === 'breath') {
      if (v.mode === 'singing') {
        v.mode = 'breath';
        v.modeStartT = event.t;
        v.modeStartScale = v.widthScale;
        v.lastT = event.t;
      }
      return;
    }

    if (event.type === 'phraseEnd') {
      if (v.mode === 'singing' || v.mode === 'breath') {
        v.mode = 'ending';
        v.modeStartT = event.t;
        v.modeStartScale = v.widthScale;
        v.lastT = event.t;
      }
      return;
    }

    if (event.type === 'leap') {
      if (v.mode === 'idle') {
        return;
      }
      v.dir = event.toCents >= event.fromCents ? 1 : -1;
      v.theta += computeLeapAngleDeltaRad(event.fromCents, event.toCents);
      v.r = applySoftEdge(
        centsToTargetRadius(event.toCents, this.radiusR),
        this.radiusR,
      );
      const dest = polarToCanvas(this.cx, this.cy, v.r, v.theta);
      const start = v.lastStampedPos ?? v.pos ?? dest;
      const color = darkenHexColor(
        this.inkColor,
        lowerOctaveDarkenFactor(event.toCents),
      );
      const wetness = computeWetness(v.voicedSeconds);
      const effectiveWidth = Math.max(1, v.currentWidth * v.widthScale);
      this.stampLine(start, dest, effectiveWidth, wetness, color);

      v.pos = dest;
      v.lastStampedPos = dest;
      v.splinePoints = [dest];
      v.lastCents = event.toCents;
      v.lastPointT = event.t;
      v.lastT = event.t;
      v.leapHoldUntilT = event.t + VISUALS_CONFIG.position.leapHoldMs;
      return;
    }

    if (event.type === 'point') {
      if (v.mode === 'idle' || v.mode === 'ending') {
        return;
      }

      if (event.t < v.leapHoldUntilT) {
        v.lastT = event.t;
        return;
      }

      if (v.mode === 'breath') {
        v.mode = 'singing';
        v.modeStartT = event.t;
        v.modeStartScale = v.widthScale;
      }

      const dtMs = v.lastPointT !== null ? Math.max(0, event.t - v.lastPointT) : 0;
      const dtSec = dtMs / 1000;

      // Recover width after breath over 100 ms
      if (v.widthScale < 1) {
        const recoverElapsed = Math.max(0, event.t - v.modeStartT);
        const frac = clamp(
          recoverElapsed / VISUALS_CONFIG.stroke.breathRecoverMs,
          0,
          1,
        );
        v.widthScale = v.modeStartScale + (1 - v.modeStartScale) * frac;
      }

      v.voicedSeconds += dtSec;
      const baseWidth = computeStrokeWidth(event.energy, this.shortSideS);
      v.currentWidth = baseWidth;

      const pitchSpeed =
        dtSec > 0 ? (event.cents - v.lastCents) / dtSec : 0;
      if (
        Math.abs(pitchSpeed) >=
        VISUALS_CONFIG.position.steadyPitchSpeedCentsPerSec
      ) {
        v.dir = pitchSpeed > 0 ? 1 : -1;
      }

      const omega = computeOmegaRadPerSec(pitchSpeed);
      v.theta += v.dir * omega * dtSec;

      const targetR = centsToTargetRadius(event.cents, this.radiusR);
      if (v.lastPointT === null) {
        v.r = applySoftEdge(targetR, this.radiusR);
      } else {
        v.r = applySoftEdge(
          smoothRadius(v.r, targetR, dtMs),
          this.radiusR,
        );
      }

      const nextPos = polarToCanvas(this.cx, this.cy, v.r, v.theta);
      if (v.pos && dtSec > 0) {
        v.vx = (nextPos.x - v.pos.x) / dtSec;
        v.vy = (nextPos.y - v.pos.y) / dtSec;
      }

      const color = darkenHexColor(
        this.inkColor,
        lowerOctaveDarkenFactor(event.cents),
      );
      const wetness = computeWetness(v.voicedSeconds);
      const effectiveWidth = baseWidth * v.widthScale;

      this.advanceSplineAndStamp(v, nextPos, effectiveWidth, wetness, color);

      v.pos = nextPos;
      v.lastCents = event.cents;
      v.lastPointT = event.t;
      v.lastT = event.t;
    }
  }

  tick(t: number): void {
    for (const v of this.voices) {
      if (v.mode !== 'breath' && v.mode !== 'ending') {
        continue;
      }
      const dtMs = Math.max(0, t - v.lastT);
      if (dtMs <= 0 || !v.pos) {
        v.lastT = Math.max(v.lastT, t);
        continue;
      }
      const dtSec = dtMs / 1000;
      v.lastT = t;

      const decay = Math.exp(
        -dtSec * VISUALS_CONFIG.stroke.breathCoastSpeedDecayPerSec,
      );
      v.vx *= decay;
      v.vy *= decay;

      const stepScale =
        v.mode === 'ending' ? VISUALS_CONFIG.stroke.phraseEndCoastStepScale : 1;
      const nextPos: Point2D = {
        x: v.pos.x + v.vx * dtSec * stepScale,
        y: v.pos.y + v.vy * dtSec * stepScale,
      };

      const elapsed = Math.max(0, t - v.modeStartT);
      if (v.mode === 'breath') {
        const frac = clamp(
          elapsed / VISUALS_CONFIG.stroke.breathTaperDurationMs,
          0,
          1,
        );
        v.widthScale =
          v.modeStartScale +
          (VISUALS_CONFIG.stroke.breathMinWidthRatio - v.modeStartScale) * frac;
      } else {
        const frac = clamp(
          elapsed / VISUALS_CONFIG.stroke.phraseEndTaperMs,
          0,
          1,
        );
        v.widthScale = v.modeStartScale * (1 - frac);
      }

      const color = darkenHexColor(
        this.inkColor,
        lowerOctaveDarkenFactor(v.lastCents),
      );
      const wetness = computeWetness(v.voicedSeconds);
      const effectiveWidth = v.currentWidth * v.widthScale;

      if (effectiveWidth > 0.05) {
        this.stampLine(
          v.lastStampedPos ?? v.pos,
          nextPos,
          effectiveWidth,
          wetness,
          color,
        );
      }

      v.pos = nextPos;
      v.lastStampedPos = nextPos;

      if (
        v.mode === 'ending' &&
        elapsed >= VISUALS_CONFIG.stroke.phraseEndTaperMs
      ) {
        v.mode = 'idle';
        v.phraseIndex += 1;
        v.splinePoints = [];
        v.lastStampedPos = null;
      }
    }
  }

  private advanceSplineAndStamp(
    v: VoiceState,
    nextPos: Point2D,
    width: number,
    wetness: number,
    color: string,
  ): void {
    v.splinePoints.push(nextPos);
    if (v.splinePoints.length === 1) {
      this.emitStamp(nextPos, width, wetness, color);
      v.lastStampedPos = nextPos;
      return;
    }

    if (v.splinePoints.length === 2) {
      const p0 = v.splinePoints[0]!;
      const p1 = v.splinePoints[1]!;
      this.stampLine(p0, p1, width, wetness, color);
      v.lastStampedPos = p1;
      return;
    }

    if (v.splinePoints.length >= 4) {
      const len = v.splinePoints.length;
      const p0 = v.splinePoints[len - 4]!;
      const p1 = v.splinePoints[len - 3]!;
      const p2 = v.splinePoints[len - 2]!;
      const p3 = v.splinePoints[len - 1]!;
      this.stampCatmullRomSegment(v, p0, p1, p2, p3, width, wetness, color);
      if (v.splinePoints.length > 4) {
        v.splinePoints.shift();
      }
    } else {
      const len = v.splinePoints.length;
      const p0 = v.splinePoints[len - 2]!;
      const p1 = v.splinePoints[len - 1]!;
      this.stampLine(p0, p1, width, wetness, color);
      v.lastStampedPos = p1;
    }
  }

  private stampCatmullRomSegment(
    v: VoiceState,
    p0: Point2D,
    p1: Point2D,
    p2: Point2D,
    p3: Point2D,
    width: number,
    wetness: number,
    color: string,
  ): void {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const spacing = Math.max(0.5, VISUALS_CONFIG.stroke.stampSpacingRatio * width);
    const steps = Math.max(1, Math.ceil(dist / spacing));
    for (let i = 1; i <= steps; i++) {
      const pt = catmullRomPoint(p0, p1, p2, p3, i / steps);
      this.emitStamp(pt, width, wetness, color);
      v.lastStampedPos = pt;
    }
  }

  private stampLine(
    from: Point2D,
    to: Point2D,
    width: number,
    wetness: number,
    color: string,
  ): void {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const spacing = Math.max(0.5, VISUALS_CONFIG.stroke.stampSpacingRatio * width);
    const steps = Math.max(1, Math.ceil(dist / spacing));
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const pt: Point2D = {
        x: from.x + (to.x - from.x) * u,
        y: from.y + (to.y - from.y) * u,
      };
      this.emitStamp(pt, width, wetness, color);
    }
  }

  private emitStamp(
    pt: Point2D,
    width: number,
    wetness: number,
    color: string,
  ): void {
    // Consume one seeded sample for subtle deterministic radius micro-variation
    const jitter = 1 + (this.rng() - 0.5) * 0.04;
    const radius = Math.max(0.25, (width * jitter) / 2);
    const feather = computeStampFeather(width, wetness);
    this.sink({ x: pt.x, y: pt.y, radius, feather, color });
  }
}

export class Canvas2DRenderer implements Renderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private pipeline: PaintPipeline | null = null;
  private paperColor: string = VISUALS_CONFIG.fallbackColors.paper;
  private inkColor: string = VISUALS_CONFIG.fallbackColors.ink;
  private seed = 1;

  init(canvas: HTMLCanvasElement, seed: number): void {
    this.canvas = canvas;
    this.seed = seed;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    this.ctx = ctx;

    if (typeof getComputedStyle === 'function') {
      const styles = getComputedStyle(canvas);
      const paper = styles.getPropertyValue('--paper').trim();
      const ink = styles.getPropertyValue('--ink').trim();
      if (paper) this.paperColor = paper;
      if (ink) this.inkColor = ink;
    }

    this.pipeline = new PaintPipeline({
      width: canvas.width,
      height: canvas.height,
      seed,
      inkColor: this.inkColor,
      sink: (stamp) => this.drawStamp(stamp),
    });

    this.clear();
  }

  push(event: StrokeEvent): void {
    this.pipeline?.push(event);
  }

  tick(t: number): void {
    this.pipeline?.tick(t);
  }

  clear(): void {
    if (!this.canvas || !this.ctx) {
      return;
    }
    this.ctx.fillStyle = this.paperColor;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.pipeline?.reset(this.seed);
  }

  async exportPNG(): Promise<Blob> {
    if (!this.canvas) {
      throw new Error('Renderer is not initialized.');
    }
    return new Promise<Blob>((resolve, reject) => {
      this.canvas?.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to export canvas as PNG.'));
        }
      }, 'image/png');
    });
  }

  private drawStamp(stamp: Stamp): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const outerRadius = stamp.radius + stamp.feather * 0.5;
    if (stamp.feather >= 0.5 && outerRadius > stamp.radius) {
      const innerRadius = Math.max(0, stamp.radius - stamp.feather * 0.5);
      const grad = ctx.createRadialGradient(
        stamp.x,
        stamp.y,
        innerRadius,
        stamp.x,
        stamp.y,
        outerRadius,
      );
      grad.addColorStop(0, stamp.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(stamp.x, stamp.y, outerRadius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = stamp.color;
      ctx.beginPath();
      ctx.arc(stamp.x, stamp.y, stamp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
