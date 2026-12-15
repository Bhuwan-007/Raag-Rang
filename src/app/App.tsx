import { useCallback, useEffect, useRef, useState } from 'react';
import { NOTE_NAMES, noteToHz, type NoteName } from '../audio-core/calibration';
import {
  AudioEngineError,
  WebAudioEngine,
  type CalibrationMode,
  type MicDiagnostics,
} from '../audio-core/engine';
import { VOICE_PRESET } from '../config/presets';
import type { StrokeEvent, VoiceFrame } from '../contracts';
import { Canvas2DRenderer } from '../renderer/canvasRenderer';
import {
  generateFakeEvents,
  type FakePresetName,
} from '../renderer/fakeEvents';

type MicStatus = 'idle' | 'starting' | 'listening' | 'unavailable';

const FAKE_PRESETS: ReadonlyArray<{ id: FakePresetName; label: string }> = [
  { id: 'heldSa', label: 'Held Sa' },
  { id: 'heldSaWobble', label: 'Held Sa (5c wobble)' },
  { id: 'slowAscent', label: 'Slow ascent' },
  { id: 'descent', label: 'Descent' },
  { id: 'saToPaLeap', label: 'Sa to Pa leap' },
  { id: 'breathAndPhrase', label: 'Breath & 2nd phrase' },
  { id: 'aalap', label: '2-min aalap' },
];

export function App() {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const [saHz, setSaHz] = useState<number | null>(null);
  const [diagnostics, setDiagnostics] = useState<MicDiagnostics | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [manualNote, setManualNote] = useState<NoteName>('C');
  const [manualOctave, setManualOctave] = useState<number>(3);
  const [manualFineCents, setManualFineCents] = useState<number>(0);
  const [fakePreset, setFakePreset] = useState<FakePresetName>('aalap');
  const [seed, setSeed] = useState<number>(42);

  const engineRef = useRef<WebAudioEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Canvas2DRenderer | null>(null);
  const lastLiveTRef = useRef<number>(0);
  const f0Ref = useRef<HTMLElement | null>(null);
  const centsRef = useRef<HTMLElement | null>(null);
  const confidenceRef = useRef<HTMLElement | null>(null);
  const rmsRef = useRef<HTMLElement | null>(null);
  const prePeakRef = useRef<HTMLElement | null>(null);
  const postPeakRef = useRef<HTMLElement | null>(null);
  const peakRef = useRef<HTMLElement | null>(null);
  const workletChannelsRef = useRef<HTMLElement | null>(null);
  const gateRef = useRef<HTMLElement | null>(null);
  const sampleRateRef = useRef<HTMLElement | null>(null);
  const windowSizeRef = useRef<HTMLElement | null>(null);
  const centroidRef = useRef<HTMLElement | null>(null);
  const flatnessRef = useRef<HTMLElement | null>(null);
  const lastEventRef = useRef<HTMLElement | null>(null);
  const eventCountRef = useRef<HTMLElement | null>(null);
  const countRef = useRef<number>(0);

  const writeFrameToDom = useCallback((frame: VoiceFrame | null) => {
    if (f0Ref.current) {
      f0Ref.current.textContent =
        frame?.f0 !== null && frame?.f0 !== undefined
          ? `${frame.f0.toFixed(1)} Hz`
          : '—';
    }
    if (centsRef.current) {
      centsRef.current.textContent =
        frame?.cents !== null && frame?.cents !== undefined
          ? `${frame.cents >= 0 ? '+' : ''}${Math.round(frame.cents)} c`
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
    const analyserPeaks = frame ? engineRef.current?.readAnalyserPeaks() : null;
    if (prePeakRef.current) {
      prePeakRef.current.textContent = analyserPeaks
        ? analyserPeaks.preFilterPeak.toFixed(4)
        : '—';
    }
    if (postPeakRef.current) {
      postPeakRef.current.textContent = analyserPeaks
        ? analyserPeaks.postFilterPeak.toFixed(4)
        : '—';
    }
    if (peakRef.current) {
      peakRef.current.textContent =
        frame?.peak !== undefined ? frame.peak.toFixed(4) : '—';
    }
    if (workletChannelsRef.current) {
      workletChannelsRef.current.textContent =
        frame?.workletChannels !== undefined ? String(frame.workletChannels) : '—';
    }
    if (gateRef.current) {
      gateRef.current.textContent =
        frame?.gateOpen !== undefined ? (frame.gateOpen ? 'Open' : 'Closed') : '—';
    }
    if (sampleRateRef.current) {
      sampleRateRef.current.textContent =
        frame?.sampleRate !== undefined ? `${frame.sampleRate} Hz` : '—';
    }
    if (windowSizeRef.current) {
      windowSizeRef.current.textContent =
        frame?.windowSize !== undefined ? `${frame.windowSize} samples` : '—';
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

  const writeEventToDom = useCallback((event: StrokeEvent) => {
    countRef.current += 1;
    if (eventCountRef.current) {
      eventCountRef.current.textContent = String(countRef.current);
    }
    if (lastEventRef.current) {
      if (event.type === 'point') {
        lastEventRef.current.textContent = `point (${Math.round(event.cents)} c, e=${event.energy.toFixed(2)})`;
      } else if (event.type === 'leap') {
        lastEventRef.current.textContent = `leap (${Math.round(event.fromCents)} -> ${Math.round(event.toCents)} c)`;
      } else {
        lastEventRef.current.textContent = event.type;
      }
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const renderer = new Canvas2DRenderer();
    renderer.init(canvas, seed);
    rendererRef.current = renderer;
    return () => {
      rendererRef.current = null;
    };
  }, [seed]);

  useEffect(() => {
    const engine = new WebAudioEngine();
    engineRef.current = engine;
    const unsubFrame = engine.onFrame((frame) => {
      lastLiveTRef.current = frame.t;
      writeFrameToDom(frame);
      rendererRef.current?.tick(frame.t);
    });
    const unsubEvent = engine.onEvent((event) => {
      writeEventToDom(event);
      rendererRef.current?.push(event);
    });

    return () => {
      unsubFrame();
      unsubEvent();
      engine.stop();
      engineRef.current = null;
    };
  }, [writeEventToDom, writeFrameToDom]);

  const handleToggleMic = async () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }

    if (status === 'listening' || status === 'starting') {
      engine.stop();
      writeFrameToDom(null);
      setDiagnostics(null);
      setStatus('idle');
      setNotice(null);
      return;
    }

    setStatus('starting');
    setNotice(null);
    try {
      await engine.start(VOICE_PRESET);
      setDiagnostics(engine.getDiagnostics());
      setStatus('listening');
    } catch (err) {
      engine.stop();
      writeFrameToDom(null);
      setDiagnostics(null);
      setStatus('unavailable');
      if (err instanceof AudioEngineError) {
        setNotice(err.message);
      } else {
        setNotice('Could not access the microphone on this device.');
      }
    }
  };

  const handleCalibrate = async (mode: CalibrationMode) => {
    const engine = engineRef.current;
    if (!engine || status !== 'listening') {
      return;
    }
    setCalibrating(true);
    setNotice(
      mode === 'hold'
        ? 'Hold a steady Sa for ~3 seconds…'
        : 'Sing or pluck Sa 2–3 times…',
    );
    try {
      const detected = await engine.calibrate(mode);
      setSaHz(detected);
      setNotice(`Sa calibrated to ${detected.toFixed(1)} Hz`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not calibrate Sa.');
    } finally {
      setCalibrating(false);
    }
  };

  const handleManualSa = () => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    const hz = noteToHz(manualNote, manualOctave, manualFineCents);
    engine.setManualSa(hz);
    setSaHz(hz);
    setNotice(`Sa set to ${manualNote}${manualOctave} (${hz.toFixed(1)} Hz)`);
  };

  const handleRenderFakePreset = () => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) {
      return;
    }
    renderer.init(canvas, seed);
    const events = generateFakeEvents(fakePreset);
    for (const event of events) {
      renderer.push(event);
      renderer.tick(event.t);
    }
    const lastT = events[events.length - 1]?.t ?? 0;
    renderer.tick(lastT + 120);
  };

  const handleClearCanvas = () => {
    rendererRef.current?.clear();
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
        <h1 style={{ fontFamily: 'var(--font-heading)', margin: 0, fontWeight: 600 }}>
          Raag Rang
        </h1>
        <p style={{ margin: 0, opacity: 0.8 }}>
          Phase 3: Basic 2D painting &amp; look tests
        </p>
      </header>

      <section
        aria-label="Painting canvas"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
        }}
      >
        <canvas
          ref={canvasRef}
          width={720}
          height={720}
          style={{
            width: '100%',
            maxWidth: '520px',
            aspectRatio: '1 / 1',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--sage)',
            backgroundColor: 'var(--paper)',
          }}
        />
        <div
          style={{
            display: 'flex',
            gap: 'var(--space-2)',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <select
            aria-label="Look test preset"
            value={fakePreset}
            onChange={(e) => setFakePreset(e.target.value as FakePresetName)}
          >
            {FAKE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <input
            aria-label="Seed"
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
            style={{ width: '5rem' }}
          />
          <button
            type="button"
            onClick={handleRenderFakePreset}
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--paper)',
              border: 'none',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-1) var(--space-3)',
              cursor: 'pointer',
            }}
          >
            Render preset
          </button>
          <button
            type="button"
            onClick={handleClearCanvas}
            style={{
              backgroundColor: 'var(--paper)',
              color: 'var(--ink)',
              border: '1px solid var(--ink)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-1) var(--space-3)',
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      </section>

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
          {saHz ? `Sa: ${saHz.toFixed(1)} Hz` : status === 'listening' ? 'Listening' : 'Idle'}
        </span>
      </div>

      <section
        aria-label="Calibration controls"
        style={{
          padding: 'var(--space-3)',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--sage)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={status !== 'listening' || calibrating}
            onClick={() => void handleCalibrate('hold')}
            style={{
              backgroundColor: 'var(--paper)',
              color: 'var(--ink)',
              border: '1px solid var(--ink)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-1) var(--space-3)',
              cursor: status === 'listening' && !calibrating ? 'pointer' : 'not-allowed',
            }}
          >
            Hold Sa (3s)
          </button>
          <button
            type="button"
            disabled={status !== 'listening' || calibrating}
            onClick={() => void handleCalibrate('plucks')}
            style={{
              backgroundColor: 'var(--paper)',
              color: 'var(--ink)',
              border: '1px solid var(--ink)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-1) var(--space-3)',
              cursor: status === 'listening' && !calibrating ? 'pointer' : 'not-allowed',
            }}
          >
            Plucks Sa
          </button>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            aria-label="Manual note"
            value={manualNote}
            onChange={(e) => setManualNote(e.target.value as NoteName)}
          >
            {NOTE_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <select
            aria-label="Manual octave"
            value={manualOctave}
            onChange={(e) => setManualOctave(Number(e.target.value))}
          >
            {[2, 3, 4, 5].map((oct) => (
              <option key={oct} value={oct}>
                {oct}
              </option>
            ))}
          </select>
          <input
            aria-label="Fine tune cents"
            type="number"
            min={-50}
            max={50}
            value={manualFineCents}
            onChange={(e) => setManualFineCents(Number(e.target.value))}
            style={{ width: '4rem' }}
          />
          <button
            type="button"
            onClick={handleManualSa}
            style={{
              backgroundColor: 'var(--paper)',
              color: 'var(--ink)',
              border: '1px solid var(--ink)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-1) var(--space-3)',
              cursor: 'pointer',
            }}
          >
            Set manual Sa
          </button>
        </div>
      </section>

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

        <span style={{ opacity: 0.8 }}>Cents</span>
        <strong ref={centsRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Confidence</span>
        <strong ref={confidenceRef}>—</strong>

        <span style={{ opacity: 0.8 }}>RMS (raw)</span>
        <strong ref={rmsRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Pre-filter peak</span>
        <strong ref={prePeakRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Post-filter peak</span>
        <strong ref={postPeakRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Worklet peak</span>
        <strong ref={peakRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Worklet channels</span>
        <strong ref={workletChannelsRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Gate</span>
        <strong ref={gateRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Sample rate</span>
        <strong ref={sampleRateRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Window size</span>
        <strong ref={windowSizeRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Centroid</span>
        <strong ref={centroidRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Flatness</span>
        <strong ref={flatnessRef}>—</strong>

        <span style={{ opacity: 0.8 }}>Events</span>
        <strong ref={eventCountRef}>0</strong>

        <span style={{ opacity: 0.8 }}>Last event</span>
        <strong ref={lastEventRef}>—</strong>
      </section>

      {diagnostics && (
        <section
          aria-label="Mic diagnostics"
          style={{
            padding: 'var(--space-3)',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--sage)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
            fontSize: '0.85rem',
            wordBreak: 'break-word',
          }}
        >
          <strong>Track &amp; filter diagnostics</strong>
          <span>Label: {diagnostics.trackLabel || '(empty)'}</span>
          <span>
            State: {diagnostics.trackReadyState} · Muted:{' '}
            {String(diagnostics.trackMuted)}
          </span>
          <span>
            Settings: ch={diagnostics.settings.channelCount ?? '—'}, sr=
            {diagnostics.settings.sampleRate ?? '—'}, deviceId=
            {diagnostics.settings.deviceId ?? '—'}
          </span>
          <span>
            Filter: {diagnostics.filterType} @ {diagnostics.filterFrequencyHz} Hz
            (ctx sr={diagnostics.contextSampleRate})
          </span>
          <span>
            Constraints: {JSON.stringify(diagnostics.appliedConstraints)}
          </span>
        </section>
      )}
    </main>
  );
}
