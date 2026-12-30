import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioEngineError,
  WebAudioEngine,
  type CalibrationMode,
  type MicDiagnostics,
} from '../audio-core/engine';
import { centsToSwara } from '../audio-core/raagMatcher';
import { FEATURES } from '../config/features';
import { VOICE_PRESET } from '../config/presets';
import { selectSceneId } from '../config/scenes';
import type { RaagStatus, StrokeEvent, VoiceFrame } from '../contracts';
import { Canvas2DRenderer } from '../renderer/canvasRenderer';
import { exportHighResPNG } from '../renderer/export';
import { CalibrateScreen } from './CalibrateScreen';
import { FinishScreen } from './FinishScreen';
import { SceneCanvas } from './scene/SceneCanvas';
import { StaffRibbon } from './StaffRibbon';
import { StudioScreen, type StudioProRefs } from './StudioScreen';
import { WelcomeScreen } from './WelcomeScreen';

type Screen = 'welcome' | 'calibrate' | 'studio' | 'finish';
type MicStatus = 'idle' | 'starting' | 'listening' | 'unavailable';

const SWARA_SYMBOLS = ['S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'] as const;
const SILENCE_HINT_MS = 6000;

export function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [saHz, setSaHz] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [silenceHint, setSilenceHint] = useState(false);
  const [raagLabel, setRaagLabel] = useState('Listening...');
  const [matchedRaag, setMatchedRaag] = useState<string | null>(null);
  const [manualRaag, setManualRaag] = useState('');
  const [raagOptions, setRaagOptions] = useState<string[]>([]);
  const [activeSwaraIndex, setActiveSwaraIndex] = useState<number | null>(null);
  const [diagnostics, setDiagnostics] = useState<MicDiagnostics | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const seedRef = useRef<number>(42);
  const voiceEnergyRef = useRef<number>(0);
  const engineRef = useRef<WebAudioEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Canvas2DRenderer | null>(null);
  const levelBarRef = useRef<HTMLDivElement | null>(null);

  const screenRef = useRef<Screen>('welcome');
  const pausedRef = useRef<boolean>(false);
  const lastVoicedMsRef = useRef<number>(0);
  const voicedSecondsRef = useRef<number>(0);
  const lastPointMsRef = useRef<number | null>(null);
  const eventCountValRef = useRef<number>(0);
  const finishedEventsRef = useRef<readonly StrokeEvent[]>([]);

  const f0Ref = useRef<HTMLElement | null>(null);
  const swaraRef = useRef<HTMLElement | null>(null);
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
  const voicedSecRef = useRef<HTMLElement | null>(null);
  const eventCountRef = useRef<HTMLElement | null>(null);
  const lastEventRef = useRef<HTMLElement | null>(null);

  const proRefs: StudioProRefs = useMemo(
    () => ({
      f0Ref,
      swaraRef,
      centsRef,
      confidenceRef,
      rmsRef,
      prePeakRef,
      postPeakRef,
      peakRef,
      workletChannelsRef,
      gateRef,
      sampleRateRef,
      windowSizeRef,
      centroidRef,
      flatnessRef,
      voicedSecRef,
      eventCountRef,
      lastEventRef,
    }),
    [],
  );

  screenRef.current = screen;
  pausedRef.current = paused;

  const writeFrameToDom = useCallback(
    (frame: VoiceFrame | null) => {
      if (levelBarRef.current) {
        const pct = frame ? Math.min(100, Math.round(frame.rms * 600)) : 0;
        levelBarRef.current.style.width = `${pct}%`;
      }
      if (proRefs.f0Ref.current) {
        proRefs.f0Ref.current.textContent =
          frame?.f0 !== null && frame?.f0 !== undefined
            ? `${frame.f0.toFixed(1)} Hz`
            : '—';
      }
      if (proRefs.swaraRef.current) {
        proRefs.swaraRef.current.textContent =
          frame?.cents !== null && frame?.cents !== undefined
            ? (SWARA_SYMBOLS[centsToSwara(frame.cents)] ?? '—')
            : '—';
      }
      if (proRefs.centsRef.current) {
        proRefs.centsRef.current.textContent =
          frame?.cents !== null && frame?.cents !== undefined
            ? `${frame.cents >= 0 ? '+' : ''}${Math.round(frame.cents)} c`
            : '—';
      }
      if (proRefs.confidenceRef.current) {
        proRefs.confidenceRef.current.textContent = frame
          ? frame.confidence.toFixed(2)
          : '—';
      }
      if (proRefs.rmsRef.current) {
        proRefs.rmsRef.current.textContent = frame ? frame.rms.toFixed(4) : '—';
      }
      const peaks = frame ? engineRef.current?.readAnalyserPeaks() : null;
      if (proRefs.prePeakRef.current) {
        proRefs.prePeakRef.current.textContent = peaks
          ? peaks.preFilterPeak.toFixed(4)
          : '—';
      }
      if (proRefs.postPeakRef.current) {
        proRefs.postPeakRef.current.textContent = peaks
          ? peaks.postFilterPeak.toFixed(4)
          : '—';
      }
      if (proRefs.peakRef.current) {
        proRefs.peakRef.current.textContent =
          frame?.peak !== undefined ? frame.peak.toFixed(4) : '—';
      }
      if (proRefs.workletChannelsRef.current) {
        proRefs.workletChannelsRef.current.textContent =
          frame?.workletChannels !== undefined ? String(frame.workletChannels) : '—';
      }
      if (proRefs.gateRef.current) {
        proRefs.gateRef.current.textContent =
          frame?.gateOpen !== undefined ? (frame.gateOpen ? 'Open' : 'Closed') : '—';
      }
      if (proRefs.sampleRateRef.current) {
        proRefs.sampleRateRef.current.textContent =
          frame?.sampleRate !== undefined ? `${frame.sampleRate} Hz` : '—';
      }
      if (proRefs.windowSizeRef.current) {
        proRefs.windowSizeRef.current.textContent =
          frame?.windowSize !== undefined ? `${frame.windowSize} samples` : '—';
      }
      if (proRefs.centroidRef.current) {
        proRefs.centroidRef.current.textContent = frame
          ? `${Math.round(frame.centroid)} Hz`
          : '—';
      }
      if (proRefs.flatnessRef.current) {
        proRefs.flatnessRef.current.textContent = frame
          ? frame.flatness.toFixed(3)
          : '—';
      }
    },
    [proRefs],
  );

  const writeEventToDom = useCallback(
    (event: StrokeEvent) => {
      eventCountValRef.current += 1;
      if (proRefs.eventCountRef.current) {
        proRefs.eventCountRef.current.textContent = String(eventCountValRef.current);
      }
      if (event.type === 'point') {
        if (lastPointMsRef.current !== null) {
          const dt = Math.min(0.25, Math.max(0, (event.t - lastPointMsRef.current) / 1000));
          voicedSecondsRef.current += dt;
        }
        lastPointMsRef.current = event.t;
        if (proRefs.voicedSecRef.current) {
          proRefs.voicedSecRef.current.textContent = `${voicedSecondsRef.current.toFixed(1)} s`;
        }
      } else if (event.type === 'phraseEnd' || event.type === 'breath') {
        lastPointMsRef.current = null;
      }
      if (proRefs.lastEventRef.current) {
        if (event.type === 'point') {
          proRefs.lastEventRef.current.textContent = `point (${Math.round(event.cents)} c)`;
        } else if (event.type === 'leap') {
          proRefs.lastEventRef.current.textContent = `leap (${Math.round(event.fromCents)} -> ${Math.round(event.toCents)} c)`;
        } else {
          proRefs.lastEventRef.current.textContent = event.type;
        }
      }
    },
    [proRefs],
  );

  const startMic = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setMicStatus('starting');
    setMicNotice(null);
    try {
      await engine.start(VOICE_PRESET);
      setDiagnostics(engine.getDiagnostics());
      setMicStatus('listening');
    } catch (err) {
      engine.stop();
      setDiagnostics(null);
      setMicStatus('unavailable');
      setMicNotice(
        err instanceof AudioEngineError
          ? err.message
          : 'Could not access the microphone on this device.',
      );
    }
  }, []);

  useEffect(() => {
    const engine = new WebAudioEngine();
    engineRef.current = engine;
    setRaagOptions(engine.getRaagNames());

    const unsubFrame = engine.onFrame((frame) => {
      writeFrameToDom(frame);
      if (screenRef.current === 'studio' && !pausedRef.current) {
        rendererRef.current?.tick(frame.t);
        if (frame.f0 !== null && frame.cents !== null) {
          const swara = centsToSwara(frame.cents);
          setActiveSwaraIndex((prev) => (prev === swara ? prev : swara));
          lastVoicedMsRef.current = performance.now();
          setSilenceHint((prev) => (prev ? false : prev));
        } else {
          voiceEnergyRef.current = 0;
          setActiveSwaraIndex((prev) => (prev === null ? prev : null));
          if (performance.now() - lastVoicedMsRef.current > SILENCE_HINT_MS) {
            setSilenceHint((prev) => (prev ? prev : true));
          }
        }
      }
    });

    const unsubEvent = engine.onEvent((event) => {
      if (screenRef.current !== 'studio' || pausedRef.current) {
        return;
      }
      writeEventToDom(event);
      rendererRef.current?.push(event);
      if (event.type === 'point') {
        voiceEnergyRef.current = event.energy;
      } else if (event.type === 'phraseEnd' || event.type === 'breath') {
        voiceEnergyRef.current = 0;
      } else if (event.type === 'raag') {
        setRaagLabel(formatRaagLabel(event.status, event.raag));
        setMatchedRaag(event.status === 'matched' ? event.raag : null);
      }
    });

    return () => {
      unsubFrame();
      unsubEvent();
      engine.stop();
      engineRef.current = null;
    };
  }, [writeEventToDom, writeFrameToDom]);

  useEffect(() => {
    if (screen !== 'studio') {
      rendererRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Canvas2DRenderer();
    renderer.init(canvas, seedRef.current);
    rendererRef.current = renderer;
    lastVoicedMsRef.current = performance.now();
    return () => {
      rendererRef.current = null;
    };
  }, [screen]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleEnterCalibrate = () => {
    setScreen('calibrate');
    if (micStatus !== 'listening') {
      void startMic();
    }
  };

  const handleCalibrate = async (mode: CalibrationMode) => {
    const engine = engineRef.current;
    if (!engine) return;
    const detected = await engine.calibrate(mode);
    setSaHz(detected);
  };

  const handleManualSa = (hz: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setManualSa(hz);
    setSaHz(hz);
  };

  const handleStartStudio = () => {
    engineRef.current?.getEventLog().clear();
    eventCountValRef.current = 0;
    voicedSecondsRef.current = 0;
    lastPointMsRef.current = null;
    setPaused(false);
    setSilenceHint(false);
    setRaagLabel(manualRaag ? `Closest to Raag ${manualRaag}` : 'Listening...');
    setScreen('studio');
  };

  const handleTogglePause = () => {
    setPaused((prev) => !prev);
  };

  const handleFinish = async () => {
    const events = [...(engineRef.current?.getEventLog().getEvents() ?? [])];
    finishedEventsRef.current = events;
    engineRef.current?.stop();
    setMicStatus('idle');
    setScreen('finish');

    try {
      const blob = await exportHighResPNG({
        events,
        seed: seedRef.current,
        size: 1024,
        raagLabel,
      });
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch {
      setPreviewUrl(null);
    }
  };

  const handleDownloadPng = async (signature: string) => {
    const blob = await exportHighResPNG({
      events: finishedEventsRef.current,
      seed: seedRef.current,
      size: 2048,
      raagLabel,
      signature,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'raag-rang.png';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSingAgain = () => {
    seedRef.current += 1;
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setScreen('calibrate');
    void startMic();
  };

  const handleManualRaagChange = (value: string) => {
    setManualRaag(value);
    engineRef.current?.setManualRaag(value || null);
  };

  const handleSceneTextColor = useCallback((textColor: string) => {
    document.documentElement.style.setProperty('--text-on-scene', textColor);
  }, []);

  const activeSceneId = selectSceneId({
    manualRaag: manualRaag || null,
    matchedRaag,
    hour: new Date().getHours(),
  });
  const micOpenInStudio =
    screen === 'studio' && micStatus === 'listening' && !paused;

  return (
    <div className={`rr-shell ${screen === 'studio' ? 'rr-shell--calm' : ''}`}>
      {FEATURES.scenes && (
        <SceneCanvas
          sceneId={activeSceneId}
          isManualScene={Boolean(manualRaag)}
          calmMode={screen === 'studio'}
          voiceEnergyRef={voiceEnergyRef}
          onTextColorChange={handleSceneTextColor}
        />
      )}
      <main className="rr-layer">
        {FEATURES.ribbon && (
          <StaffRibbon
            saHz={saHz}
            micOpen={micOpenInStudio}
            activeSwaraIndex={activeSwaraIndex}
          />
        )}
        {screen === 'welcome' && (
          <WelcomeScreen onStart={handleEnterCalibrate} />
        )}

        {screen === 'calibrate' && (
          <CalibrateScreen
            micStatus={micStatus}
            micNotice={micNotice}
            saHz={saHz}
            levelBarRef={levelBarRef}
            onRetryMic={() => void startMic()}
            onCalibrate={handleCalibrate}
            onManualSa={handleManualSa}
            onContinue={handleStartStudio}
          />
        )}

        {screen === 'studio' && (
          <StudioScreen
            canvasRef={canvasRef}
            saHz={saHz}
            raagLabel={raagLabel}
            manualRaag={manualRaag}
            raagOptions={raagOptions}
            paused={paused}
            silenceHint={silenceHint}
            micNotice={micNotice}
            diagnostics={diagnostics}
            proRefs={proRefs}
            onManualRaagChange={handleManualRaagChange}
            onTogglePause={handleTogglePause}
            onFinish={() => void handleFinish()}
            onRecalibrate={() => {
              setScreen('calibrate');
              if (micStatus !== 'listening') {
                void startMic();
              }
            }}
          />
        )}

        {screen === 'finish' && (
          <FinishScreen
            previewUrl={previewUrl}
            raagLabel={raagLabel}
            onDownloadPng={handleDownloadPng}
            onSingAgain={handleSingAgain}
          />
        )}
      </main>
    </div>
  );
}

function formatRaagLabel(status: RaagStatus, raag: string | null): string {
  if (status === 'matched' && raag) {
    return `Closest to Raag ${raag}`;
  }
  if (status === 'freeFlow') {
    return 'Free Flow';
  }
  return 'Listening...';
}
