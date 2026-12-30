import {
  SCENE_MOTION_CONFIG,
  getSceneById,
  type Scene,
} from '../../config/scenes';

export type QualityTier = 'high' | 'medium' | 'low';

type CachedLayers = {
  width: number;
  height: number;
  canvases: HTMLCanvasElement[];
};

type Particle = {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
};

export class SceneEngine {
  private width = 1;
  private height = 1;
  private currentScene: Scene;
  private nextScene: Scene | null = null;
  private fadeProgress = 0;
  private lastSwitchAtMs = -Infinity;

  private readonly layerCache = new Map<string, CachedLayers>();
  private particles: Particle[] = [];
  private qualityTier: QualityTier = 'high';
  private frameTimes: number[] = [];

  private smoothedEnergy = 0;
  private lightningAlpha = 0;
  private nextLightningAtMs = 4000;
  private totalTimeMs = 0;

  constructor(initialSceneId: string) {
    this.currentScene = getSceneById(initialSceneId);
    this.resetParticles(this.currentScene);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) {
      return;
    }
    this.width = w;
    this.height = h;
    this.layerCache.clear();
    this.resetParticles(this.nextScene ?? this.currentScene);
  }

  requestScene(sceneId: string, nowMs: number, isManual = false): void {
    const activeTarget = this.nextScene ?? this.currentScene;
    if (activeTarget.id === sceneId) {
      return;
    }
    if (
      !isManual &&
      nowMs - this.lastSwitchAtMs < SCENE_MOTION_CONFIG.minSwitchIntervalMs
    ) {
      return;
    }

    if (this.nextScene && this.fadeProgress >= 0.5) {
      this.currentScene = this.nextScene;
    }
    this.nextScene = getSceneById(sceneId);
    this.fadeProgress = 0;
    this.lastSwitchAtMs = nowMs;
    this.resetParticles(this.nextScene);
  }

  getActiveScene(): Scene {
    return this.nextScene ?? this.currentScene;
  }

  getQualityTier(): QualityTier {
    return this.qualityTier;
  }

  recordFrameDuration(frameMs: number): void {
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length > SCENE_MOTION_CONFIG.quality.sampleWindow) {
      this.frameTimes.shift();
    }
    if (this.frameTimes.length < 8) {
      return;
    }
    const avg =
      this.frameTimes.reduce((sum, v) => sum + v, 0) / this.frameTimes.length;
    if (avg > SCENE_MOTION_CONFIG.quality.lowThresholdMs) {
      this.qualityTier = 'low';
    } else if (avg > SCENE_MOTION_CONFIG.quality.mediumThresholdMs) {
      this.qualityTier = 'medium';
    } else {
      this.qualityTier = 'high';
    }
  }

  stepAndDraw(
    ctx: CanvasRenderingContext2D,
    dtMs: number,
    voiceEnergy: number,
    reducedMotion: boolean,
  ): void {
    const clampedDt = Math.min(100, Math.max(0, dtMs));
    this.totalTimeMs += clampedDt;

    // Smooth voice energy
    const energyAlpha =
      1 - Math.exp(-clampedDt / SCENE_MOTION_CONFIG.voiceEnergyTauMs);
    this.smoothedEnergy +=
      energyAlpha * (Math.max(0, Math.min(1, voiceEnergy)) - this.smoothedEnergy);

    // Advance cross-fade
    if (this.nextScene) {
      this.fadeProgress = Math.min(
        1,
        this.fadeProgress + clampedDt / SCENE_MOTION_CONFIG.crossfadeMs,
      );
      if (this.fadeProgress >= 1) {
        this.currentScene = this.nextScene;
        this.nextScene = null;
        this.fadeProgress = 0;
      }
    }

    this.drawScene(ctx, this.currentScene, 1, reducedMotion);
    if (this.nextScene) {
      this.drawScene(ctx, this.nextScene, this.fadeProgress, reducedMotion);
    }

    const activeScene = this.nextScene ?? this.currentScene;

    // Lightning effect (Megh Malhar)
    if (!reducedMotion && activeScene.effects?.includes('lightning')) {
      if (this.totalTimeMs >= this.nextLightningAtMs) {
        this.lightningAlpha = 0.32;
        const span =
          SCENE_MOTION_CONFIG.lightningMaxIntervalMs -
          SCENE_MOTION_CONFIG.lightningMinIntervalMs;
        this.nextLightningAtMs =
          this.totalTimeMs +
          SCENE_MOTION_CONFIG.lightningMinIntervalMs +
          Math.random() * span;
      }
      if (this.lightningAlpha > 0.005) {
        ctx.save();
        ctx.fillStyle = `rgba(235, 244, 255, ${this.lightningAlpha})`;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
        this.lightningAlpha *= Math.exp(
          -clampedDt / (SCENE_MOTION_CONFIG.lightningFadeMs * 0.4),
        );
      } else {
        this.lightningAlpha = 0;
      }
    }

    // Particles
    if (!reducedMotion && this.qualityTier !== 'low' && activeScene.particles) {
      this.updateAndDrawParticles(ctx, activeScene, clampedDt);
    }
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    alpha: number,
    reducedMotion: boolean,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    skyGrad.addColorStop(0, scene.palette.skyTop);
    skyGrad.addColorStop(1, scene.palette.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    const cache = this.getOrBuildLayerCache(scene);
    let layerIdx = 0;
    for (const layer of scene.layers) {
      if (layer.kind === 'sky') {
        continue;
      }
      const offscreen = cache.canvases[layerIdx];
      layerIdx += 1;
      if (!offscreen) {
        continue;
      }
      const driftPx = reducedMotion
        ? 0
        : ((this.totalTimeMs / 1000) * layer.drift) % this.width;
      const x1 = -driftPx;
      ctx.drawImage(offscreen, x1, 0);
      ctx.drawImage(offscreen, x1 + this.width, 0);
    }

    ctx.restore();
  }

  private getOrBuildLayerCache(scene: Scene): CachedLayers {
    const existing = this.layerCache.get(scene.id);
    if (
      existing &&
      existing.width === this.width &&
      existing.height === this.height
    ) {
      return existing;
    }

    const canvases: HTMLCanvasElement[] = [];
    let hillColorIdx = 0;

    for (const layer of scene.layers) {
      if (layer.kind === 'sky') {
        continue;
      }
      const off = document.createElement('canvas');
      off.width = this.width;
      off.height = this.height;
      const octx = off.getContext('2d');
      if (octx) {
        if (layer.kind === 'inkHills') {
          const color =
            scene.palette.hills[
              hillColorIdx % Math.max(1, scene.palette.hills.length)
            ] ?? scene.palette.hills[0] ?? '#7F9084';
          hillColorIdx += 1;
          paintInkHillLayer(octx, this.width, this.height, layer.depth, color);
        } else if (layer.kind === 'mist') {
          paintMistLayer(
            octx,
            this.width,
            this.height,
            layer.depth,
            scene.palette.mist,
          );
        }
      }
      canvases.push(off);
    }

    const entry = { width: this.width, height: this.height, canvases };
    this.layerCache.set(scene.id, entry);
    return entry;
  }

  private resetParticles(scene: Scene): void {
    this.particles = [];
    if (!scene.particles) {
      return;
    }
    const maxCount = Math.ceil(scene.particles.density * 2.5);
    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        speed: 0.7 + Math.random() * 0.6,
        size: 1 + Math.random() * 2,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
  }

  private updateAndDrawParticles(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    dtMs: number,
  ): void {
    const cfg = scene.particles;
    if (!cfg) return;

    const dtSec = dtMs / 1000;
    const tierScale = this.qualityTier === 'medium' ? 0.5 : 1;
    const voiceBoost =
      scene.reactsToVoice?.target === 'density'
        ? 1 + this.smoothedEnergy * scene.reactsToVoice.amount
        : 1;
    const activeCount = Math.min(
      this.particles.length,
      Math.round(cfg.density * tierScale * voiceBoost),
    );

    ctx.save();
    if (cfg.kind === 'rain') {
      ctx.strokeStyle = scene.palette.mist;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < activeCount; i++) {
        const p = this.particles[i]!;
        p.x += cfg.wind * p.speed * dtSec;
        p.y += 420 * p.speed * dtSec;
        if (p.y > this.height) {
          p.y = -20;
          p.x = Math.random() * this.width;
        }
        if (p.x < 0) p.x += this.width;
        if (p.x > this.width) p.x -= this.width;

        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + cfg.wind * 0.03, p.y + 14 * p.speed);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = scene.palette.accent;
      for (let i = 0; i < activeCount; i++) {
        const p = this.particles[i]!;
        p.x += cfg.wind * p.speed * dtSec;
        p.y -= 14 * p.speed * dtSec;
        if (p.y < -10) {
          p.y = this.height + 10;
          p.x = Math.random() * this.width;
        }
        if (p.x < 0) p.x += this.width;
        if (p.x > this.width) p.x -= this.width;

        ctx.globalAlpha = p.alpha * 0.7;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function paintInkHillLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  depth: number,
  color: string,
): void {
  const baseY = height * (0.56 + depth * 0.24);
  const amp = height * (0.08 + (1 - depth) * 0.05);
  const phase = depth * 4.2;

  ctx.save();
  for (let pass = 0; pass < 3; pass++) {
    ctx.globalAlpha = pass === 0 ? 0.42 : pass === 1 ? 0.35 : 0.72;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);

    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = u * width;
      const angle = u * Math.PI * 2;
      const ridge =
        Math.sin(angle + phase) * 0.55 +
        Math.sin(angle * 2 + phase * 1.7) * 0.3 +
        Math.cos(angle * 3 + phase * 0.6) * 0.15;
      const y = baseY + pass * 6 + ridge * amp;
      ctx.lineTo(x, y);
    }

    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function paintMistLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  depth: number,
  mistColor: string,
): void {
  const centerY = height * (0.55 + depth * 0.2);
  const bandH = height * 0.22;
  const grad = ctx.createLinearGradient(0, centerY - bandH, 0, centerY + bandH);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.5, mistColor);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = grad;
  ctx.fillRect(0, centerY - bandH, width, bandH * 2);
  ctx.restore();
}
