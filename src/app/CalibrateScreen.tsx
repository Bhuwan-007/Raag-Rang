import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  NOTE_NAMES,
  hzToNoteLabel,
  noteToHz,
  type NoteName,
} from '../audio-core/calibration';
import type { CalibrationMode } from '../audio-core/engine';

export type CalibrateScreenProps = {
  micStatus: 'idle' | 'starting' | 'listening' | 'unavailable';
  micNotice: string | null;
  saHz: number | null;
  levelBarRef: RefObject<HTMLDivElement | null>;
  onRetryMic: () => void;
  onCalibrate: (mode: CalibrationMode) => Promise<void>;
  onManualSa: (hz: number) => void;
  onContinue: () => void;
};

const RING_RADIUS = 58;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function CalibrateScreen({
  micStatus,
  micNotice,
  saHz,
  levelBarRef,
  onRetryMic,
  onCalibrate,
  onManualSa,
  onContinue,
}: CalibrateScreenProps) {
  const [calibrating, setCalibrating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [calNotice, setCalNotice] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [manualNote, setManualNote] = useState<NoteName>('C');
  const [manualOctave, setManualOctave] = useState<number>(3);
  const [manualFineCents, setManualFineCents] = useState<number>(0);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const runTimedCalibration = async (mode: CalibrationMode) => {
    setCalibrating(true);
    setCalNotice(null);
    setProgress(0);
    const durationMs = mode === 'plucks' ? 3500 : 3000;
    const start = performance.now();

    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - start;
      setProgress(Math.min(1, elapsed / durationMs));
    }, 60);

    try {
      await onCalibrate(mode);
      setProgress(1);
    } catch (err) {
      setProgress(0);
      setCalNotice(
        err instanceof Error
          ? err.message
          : 'Could not hear a steady note. Try singing a little closer or use Manual Sa under Advanced.',
      );
    } finally {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setCalibrating(false);
    }
  };

  const handleSetManual = () => {
    setCalNotice(null);
    onManualSa(noteToHz(manualNote, manualOctave, manualFineCents));
  };

  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const saLabel = saHz !== null ? hzToNoteLabel(saHz) : 'Sa';
  const combinedNotice = micNotice ?? calNotice;

  return (
    <section className="rr-calibrate" aria-label="Calibrate Sa">
      <div className="rr-panel rr-calibrate__card">
        <h2 className="rr-heading">Sing your Sa and hold it</h2>
        <p style={{ margin: 0, opacity: 0.85 }}>
          Hold any comfortable note for 3 seconds. Use headphones if playing a tanpura.
        </p>

        <div className="rr-ring-wrap" aria-hidden="true">
          <svg className="rr-ring-svg" viewBox="0 0 144 144">
            <circle className="rr-ring-track" cx="72" cy="72" r={RING_RADIUS} />
            <circle
              className="rr-ring-fill"
              cx="72"
              cy="72"
              r={RING_RADIUS}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="rr-ring-center">{saLabel}</span>
        </div>

        <div className="rr-meter" aria-label="Microphone level">
          <div ref={levelBarRef} className="rr-meter__bar" />
        </div>

        {saHz !== null && !calibrating && (
          <p className="rr-heading" style={{ fontSize: '1.15rem' }}>
            Your Sa: {saLabel} ({saHz.toFixed(1)} Hz)
          </p>
        )}

        {combinedNotice && (
          <p className="rr-notice" role="status">
            {combinedNotice}
          </p>
        )}

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'center' }}>
          {micStatus === 'unavailable' || micStatus === 'idle' ? (
            <button type="button" className="rr-btn rr-btn--primary" onClick={onRetryMic}>
              {micStatus === 'unavailable' ? 'Try microphone again' : 'Enable microphone'}
            </button>
          ) : (
            <button
              type="button"
              className="rr-btn rr-btn--primary"
              disabled={micStatus !== 'listening' || calibrating}
              onClick={() => void runTimedCalibration('hold')}
            >
              {micStatus === 'starting'
                ? 'Starting microphone…'
                : calibrating
                  ? 'Listening…'
                  : saHz !== null
                    ? 'Retry'
                    : 'Listen for Sa (3s)'}
            </button>
          )}

          {saHz !== null && !calibrating && (
            <button
              type="button"
              className="rr-btn rr-btn--primary"
              onClick={onContinue}
            >
              Continue
            </button>
          )}
        </div>

        <button
          type="button"
          className="rr-btn rr-btn--quiet"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? 'Hide Advanced' : 'Advanced'}
        </button>

        {showAdvanced && (
          <div className="rr-advanced">
            <button
              type="button"
              className="rr-btn rr-btn--quiet"
              disabled={micStatus !== 'listening' || calibrating}
              onClick={() => void runTimedCalibration('plucks')}
            >
              Plucks Sa (2–3 plucks)
            </button>

            <div
              style={{
                display: 'flex',
                gap: 'var(--space-2)',
                justifyContent: 'center',
                flexWrap: 'wrap',
              }}
            >
              <select
                aria-label="Manual note"
                className="rr-select"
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
                className="rr-select"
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
                className="rr-input"
                type="number"
                min={-50}
                max={50}
                value={manualFineCents}
                onChange={(e) => setManualFineCents(Number(e.target.value))}
                style={{ width: '4.5rem' }}
              />
              <button
                type="button"
                className="rr-btn rr-btn--quiet"
                onClick={handleSetManual}
              >
                Set manual Sa
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
