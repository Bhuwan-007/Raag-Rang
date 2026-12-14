import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngineError, WebAudioEngine } from '../audio-core/engine';
import { VOICE_PRESET } from '../config/presets';
import type { VoiceFrame } from '../contracts';

type MicStatus = 'idle' | 'starting' | 'listening' | 'unavailable';

export function App() {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [notice, setNotice] = useState<string | null>(null);

  const engineRef = useRef<WebAudioEngine | null>(null);
  const f0Ref = useRef<HTMLElement | null>(null);
  const confidenceRef = useRef<HTMLElement | null>(null);
  const rmsRef = useRef<HTMLElement | null>(null);
  const centroidRef = useRef<HTMLElement | null>(null);
  const flatnessRef = useRef<HTMLElement | null>(null);

  const writeFrameToDom = useCallback((frame: VoiceFrame | null) => {
    if (f0Ref.current) {
      f0Ref.current.textContent =
        frame?.f0 !== null && frame?.f0 !== undefined
          ? `${frame.f0.toFixed(1)} Hz`
          : '—';
    }
    if (confidenceRef.current) {
      confidenceRef.current.textContent = frame
        ? frame.confidence.toFixed(2)
        : '—';
    }
    if (rmsRef.current) {
      rmsRef.current.textContent = frame ? frame.rms.toFixed(4) : '—';
    }
    if (centroidRef.current) {
      centroidRef.current.textContent = frame
        ? `${Math.round(frame.centroid)} Hz`
        : '—';
    }
    if (flatnessRef.current) {
      flatnessRef.current.textContent = frame
        ? frame.flatness.toFixed(3)
        : '—';
    }
  }, []);

  useEffect(() => {
    const engine = new WebAudioEngine();
    engineRef.current = engine;
    const unsubscribe = engine.onFrame((frame) => {
      writeFrameToDom(frame);
    });

    return () => {
      unsubscribe();
      engine.stop();
      engineRef.current = null;
    };
  }, [writeFrameToDom]);

  const handleToggleMic = async () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }

    if (status === 'listening' || status === 'starting') {
      engine.stop();
      writeFrameToDom(null);
      setStatus('idle');
      setNotice(null);
      return;
    }

    setStatus('starting');
    setNotice(null);
    try {
      await engine.start(VOICE_PRESET);
      setStatus('listening');
    } catch (err) {
      engine.stop();
      writeFrameToDom(null);
      setStatus('unavailable');
      if (err instanceof AudioEngineError) {
        setNotice(err.message);
      } else {
        setNotice('Could not access the microphone on this device.');
      }
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--paper)',
        color: 'var(--ink)',
        fontFamily: 'var(--font-body)',
        padding: 'var(--space-4)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
        maxWidth: '520px',
        margin: '0 auto',
      }}
    >
      <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        <h1
          style={{
            fontFamily: 'var(--font-heading)',
            margin: 0,
            fontWeight: 600,
          }}
        >
          Raag Rang
        </h1>
        <p style={{ margin: 0, opacity: 0.8 }}>
          Voice capture and pitch debug (Voice preset: {VOICE_PRESET.pitchRangeHz[0]}–
          {VOICE_PRESET.pitchRangeHz[1]} Hz)
        </p>
      </header>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
        <button
          type="button"
          onClick={() => void handleToggleMic()}
          disabled={status === 'starting'}
          style={{
            backgroundColor: status === 'listening' ? 'var(--indigo)' : 'var(--accent)',
            color: 'var(--paper)',
            border: 'none',
            borderRadius: 'var(--radius)',
            padding: 'var(--space-2) var(--space-4)',
            fontFamily: 'var(--font-body)',
            fontSize: '1rem',
            cursor: status === 'starting' ? 'wait' : 'pointer',
            transition: 'background-color var(--motion-duration) var(--motion-easing)',
          }}
        >
          {status === 'listening'
            ? 'Stop mic'
            : status === 'starting'
              ? 'Starting…'
              : 'Start mic'}
        </button>

        <span style={{ fontSize: '0.95rem', opacity: 0.85 }}>
          {status === 'listening' ? 'Listening' : 'Idle'}
        </span>
      </div>

      {notice && (
        <p
          role="status"
          style={{
            margin: 0,
            padding: 'var(--space-3)',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--gold)',
            backgroundColor: 'var(--paper)',
            color: 'var(--ink)',
          }}
        >
          {notice}
        </p>
      )}

      <section
        aria-label="Audio debug panel"
        style={{
          padding: 'var(--space-3)',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--sage)',
          display: 'grid',
          gridTemplateColumns: '1fr auto',
          rowGap: 'var(--space-2)',
          columnGap: 'var(--space-4)',
        }}
      >
        <span style={{ opacity: 0.8 }}>f0</span>
        <strong ref={f0Ref}>—</strong>

        <span style={{ opacity: 0.8 }}>Confidence</span>
        <strong ref={confidenceRef}>—</strong>

        <span style={{ opacity: 0.8 }}>RMS</span>
        <strong ref={rmsRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Centroid</span>
        <strong ref={centroidRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Flatness</span>
        <strong ref={flatnessRef}>—</strong>
      </section>
    </main>
  );
}
