import { useState, type RefObject } from 'react';
import { hzToNoteLabel } from '../audio-core/calibration';
import type { MicDiagnostics } from '../audio-core/engine';
import { FEATURES } from '../config/features';

export type StudioProRefs = {
  f0Ref: RefObject<HTMLElement | null>;
  swaraRef: RefObject<HTMLElement | null>;
  centsRef: RefObject<HTMLElement | null>;
  confidenceRef: RefObject<HTMLElement | null>;
  rmsRef: RefObject<HTMLElement | null>;
  prePeakRef: RefObject<HTMLElement | null>;
  postPeakRef: RefObject<HTMLElement | null>;
  peakRef: RefObject<HTMLElement | null>;
  workletChannelsRef: RefObject<HTMLElement | null>;
  gateRef: RefObject<HTMLElement | null>;
  sampleRateRef: RefObject<HTMLElement | null>;
  windowSizeRef: RefObject<HTMLElement | null>;
  centroidRef: RefObject<HTMLElement | null>;
  flatnessRef: RefObject<HTMLElement | null>;
  voicedSecRef: RefObject<HTMLElement | null>;
  eventCountRef: RefObject<HTMLElement | null>;
  lastEventRef: RefObject<HTMLElement | null>;
};

export type StudioScreenProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  saHz: number | null;
  raagLabel: string;
  manualRaag: string;
  raagOptions: readonly string[];
  paused: boolean;
  silenceHint: boolean;
  micNotice: string | null;
  diagnostics: MicDiagnostics | null;
  proRefs: StudioProRefs;
  onManualRaagChange: (raag: string) => void;
  onTogglePause: () => void;
  onFinish: () => void;
  onRecalibrate: () => void;
};

export function StudioScreen({
  canvasRef,
  saHz,
  raagLabel,
  manualRaag,
  raagOptions,
  paused,
  silenceHint,
  micNotice,
  diagnostics,
  proRefs,
  onManualRaagChange,
  onTogglePause,
  onFinish,
  onRecalibrate,
}: StudioScreenProps) {
  const [proMode, setProMode] = useState(false);
  const [changingRaag, setChangingRaag] = useState(false);

  return (
    <>
      <header className="rr-topbar">
        <span className="rr-topbar__brand">Raag Rang</span>

        <div className="rr-topbar__raag">
          <span>{raagLabel}</span>
          <button
            type="button"
            className="rr-btn rr-btn--quiet"
            onClick={() => setChangingRaag((v) => !v)}
          >
            change
          </button>
          {changingRaag && (
            <select
              aria-label="Manual raag override"
              className="rr-select"
              value={manualRaag}
              onChange={(e) => {
                onManualRaagChange(e.target.value);
                setChangingRaag(false);
              }}
            >
              <option value="">Auto</option>
              {raagOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          {saHz !== null && (
            <span style={{ fontSize: '0.88rem', opacity: 0.8 }}>
              Sa: {hzToNoteLabel(saHz)}
            </span>
          )}
          {FEATURES.professionalMode && (
            <button
              type="button"
              className="rr-btn rr-btn--quiet"
              onClick={() => setProMode((v) => !v)}
            >
              {proMode ? 'Normal' : 'Pro'}
            </button>
          )}
        </div>
      </header>

      <div
        className={`rr-studio-body ${proMode ? 'rr-studio-body--pro' : ''}`}
      >
        <div className="rr-canvas-stage">
          <canvas
            ref={canvasRef}
            width={1024}
            height={1024}
            className="rr-canvas"
            aria-label="Raag Rang painting canvas"
          />
          {micNotice && (
            <p className="rr-notice" role="status">
              {micNotice}
            </p>
          )}
          {!micNotice && silenceHint && !paused && (
            <p className="rr-notice" role="status">
              Sing or hum whenever you are ready.
            </p>
          )}
        </div>

        {proMode && (
          <aside className="rr-panel rr-pro-panel" aria-label="Professional analysis">
            <strong className="rr-heading">Analysis</strong>
            <div className="rr-pro-grid">
              <span>f0</span>
              <strong ref={proRefs.f0Ref}>—</strong>
              <span>Swara</span>
              <strong ref={proRefs.swaraRef}>—</strong>
              <span>Cents</span>
              <strong ref={proRefs.centsRef}>—</strong>
              <span>Confidence</span>
              <strong ref={proRefs.confidenceRef}>—</strong>
              <span>RMS (raw)</span>
              <strong ref={proRefs.rmsRef}>—</strong>
              <span>Pre-filter peak</span>
              <strong ref={proRefs.prePeakRef}>—</strong>
              <span>Post-filter peak</span>
              <strong ref={proRefs.postPeakRef}>—</strong>
              <span>Worklet peak</span>
              <strong ref={proRefs.peakRef}>—</strong>
              <span>Worklet channels</span>
              <strong ref={proRefs.workletChannelsRef}>—</strong>
              <span>Gate</span>
              <strong ref={proRefs.gateRef}>—</strong>
              <span>Sample rate</span>
              <strong ref={proRefs.sampleRateRef}>—</strong>
              <span>Window size</span>
              <strong ref={proRefs.windowSizeRef}>—</strong>
              <span>Centroid</span>
              <strong ref={proRefs.centroidRef}>—</strong>
              <span>Flatness</span>
              <strong ref={proRefs.flatnessRef}>—</strong>
              <span>Voiced time</span>
              <strong ref={proRefs.voicedSecRef}>0.0 s</strong>
              <span>Events</span>
              <strong ref={proRefs.eventCountRef}>0</strong>
              <span>Last event</span>
              <strong ref={proRefs.lastEventRef}>—</strong>
            </div>

            {diagnostics && (
              <div
                style={{
                  borderTop: '1px solid var(--border-soft)',
                  paddingTop: 'var(--space-2)',
                  fontSize: '0.8rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-1)',
                  wordBreak: 'break-word',
                }}
              >
                <span>Mic: {diagnostics.trackLabel || '(default)'}</span>
                <span>
                  State: {diagnostics.trackReadyState} · Muted:{' '}
                  {String(diagnostics.trackMuted)}
                </span>
                <span>
                  Filter: {diagnostics.filterType} @ {diagnostics.filterFrequencyHz} Hz
                </span>
              </div>
            )}
          </aside>
        )}
      </div>

      <footer className="rr-bottombar">
        <button type="button" className="rr-btn" onClick={onTogglePause}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="rr-btn rr-btn--primary" onClick={onFinish}>
          Finish
        </button>
        <button type="button" className="rr-btn" onClick={onRecalibrate}>
          Recalibrate
        </button>
      </footer>
    </>
  );
}
