import { useEffect, useRef, useState } from 'react';

export type StaffRibbonProps = {
  saHz: number | null;
  micOpen: boolean;
  activeSwaraIndex: number | null;
};

const SWARAS = [
  { label: 'सा', cents: 0, semitone: 0 },
  { label: 'रे', cents: 200, semitone: 2 },
  { label: 'ग', cents: 400, semitone: 4 },
  { label: 'म', cents: 500, semitone: 5 },
  { label: 'प', cents: 700, semitone: 7 },
  { label: 'ध', cents: 900, semitone: 9 },
  { label: 'नि', cents: 1100, semitone: 11 },
  { label: 'सां', cents: 1200, semitone: 0 },
] as const;

const DEFAULT_SA_HZ = 261.63;

export function StaffRibbon({
  saHz,
  micOpen,
  activeSwaraIndex,
}: StaffRibbonProps) {
  const [rippleIndex, setRippleIndex] = useState<number | null>(null);
  const [phase, setPhase] = useState(0);
  const toneCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) {
      return;
    }

    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }
      const dt = (now - last) / 1000;
      if (dt >= 1 / 30) {
        last = now;
        setPhase((p) => (p + dt * 0.45) % (Math.PI * 2));
      }
      rafId = requestAnimationFrame(step);
    };

    const handleVis = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        last = performance.now();
        rafId = requestAnimationFrame(step);
      }
    };

    document.addEventListener('visibilitychange', handleVis);
    rafId = requestAnimationFrame(step);
    return () => {
      document.removeEventListener('visibilitychange', handleVis);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    return () => {
      void toneCtxRef.current?.close().catch(() => {});
      toneCtxRef.current = null;
    };
  }, []);

  const playPlaceholderTone = (cents: number, idx: number) => {
    setRippleIndex(idx);
    window.setTimeout(() => {
      setRippleIndex((curr) => (curr === idx ? null : curr));
    }, 500);

    if (micOpen) {
      return;
    }

    try {
      const ctx = toneCtxRef.current ?? new AudioContext();
      toneCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const baseSa = saHz ?? DEFAULT_SA_HZ;
      const freq = baseSa * Math.pow(2, cents / 1200);
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.7);
    } catch {
      // Ignore Web Audio autoplay restrictions if not permitted
    }
  };

  return (
    <div className="rr-ribbon" aria-label="Swara staff ribbon">
      <svg
        className="rr-ribbon__staff"
        viewBox="0 0 1000 64"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {[16, 24, 32, 40, 48].map((baseY, lineIdx) => {
          const y1 = baseY + Math.sin(phase + lineIdx * 0.4) * 3;
          const y2 = baseY + Math.cos(phase + lineIdx * 0.4) * 3;
          const y3 = baseY + Math.sin(phase + Math.PI + lineIdx * 0.4) * 3;
          return (
            <path
              key={baseY}
              d={`M 0 ${y1} Q 250 ${y2} 500 ${y1} T 1000 ${y3}`}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
          );
        })}
      </svg>

      <div className="rr-ribbon__notes">
        {SWARAS.map((swara, idx) => {
          const isRippling = rippleIndex === idx;
          const isActive =
            activeSwaraIndex !== null && activeSwaraIndex === swara.semitone;
          const yOffset = Math.sin(phase + idx * 0.65) * 4;
          return (
            <button
              key={swara.label}
              type="button"
              className={`rr-ribbon__note ${
                isRippling ? 'rr-ribbon__note--ripple' : ''
              } ${isActive ? 'rr-ribbon__note--active' : ''}`}
              style={{ transform: `translateY(${yOffset.toFixed(1)}px)` }}
              onClick={() => playPlaceholderTone(swara.cents, idx)}
              title={
                micOpen
                  ? `${swara.label} (tone muted while mic is open)`
                  : `Play ${swara.label}`
              }
            >
              <span className="rr-ribbon__dot" />
              <span className="rr-ribbon__label">{swara.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
