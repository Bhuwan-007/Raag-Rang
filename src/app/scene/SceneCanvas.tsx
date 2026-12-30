import { useEffect, useRef, type RefObject } from 'react';
import { SCENE_MOTION_CONFIG } from '../../config/scenes';
import { SceneEngine } from './sceneEngine';

export type SceneCanvasProps = {
  sceneId: string;
  isManualScene: boolean;
  calmMode: boolean;
  voiceEnergyRef: RefObject<number>;
  onTextColorChange?: (textColor: string) => void;
};

export function SceneCanvas({
  sceneId,
  isManualScene,
  calmMode,
  voiceEnergyRef,
  onTextColorChange,
}: SceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const calmRef = useRef(calmMode);
  calmRef.current = calmMode;

  useEffect(() => {
    const engine = new SceneEngine(sceneId);
    engineRef.current = engine;
    onTextColorChange?.(engine.getActiveScene().palette.textOnScene);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.resize(w, h);
    };
    updateSize();
    window.addEventListener('resize', updateSize);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let lastTs = performance.now();
    let lastDrawTs = lastTs;

    const tick = (now: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const fpsCap = calmRef.current
        ? SCENE_MOTION_CONFIG.studioFpsCap
        : window.innerWidth <= 820
          ? SCENE_MOTION_CONFIG.phoneFpsCap
          : SCENE_MOTION_CONFIG.desktopFpsCap;
      const minInterval = 1000 / fpsCap;

      if (now - lastDrawTs >= minInterval) {
        const dt = now - lastDrawTs;
        const frameStart = performance.now();
        engine.stepAndDraw(
          ctx,
          dt,
          voiceEnergyRef.current ?? 0,
          motionQuery.matches,
        );
        engine.recordFrameDuration(performance.now() - frameStart);
        lastDrawTs = now;
      }

      lastTs = now;
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId && document.visibilityState !== 'hidden') {
        lastTs = performance.now();
        lastDrawTs = lastTs;
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    startLoop();

    return () => {
      window.removeEventListener('resize', updateSize);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.requestScene(sceneId, performance.now(), isManualScene);
    onTextColorChange?.(engine.getActiveScene().palette.textOnScene);
  }, [sceneId, isManualScene, onTextColorChange]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}
