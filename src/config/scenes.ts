/**
 * Scene data definitions and selection logic (SCENES.md, DESIGN.md).
 * Adding or editing a scene requires changing only this file.
 */

export type SceneLayerKind = 'sky' | 'inkHills' | 'mist';
export type ParticleKind = 'rain' | 'motes' | 'petals' | 'fireflies';
export type SceneEffectKind = 'lightning' | 'moon' | 'sun' | 'peacock' | 'diyas';

export type Scene = {
  id: string;
  label: { en: string; hi: string };
  trigger: { timeOfDay?: readonly [number, number]; raag?: string };
  palette: {
    skyTop: string;
    skyBottom: string;
    hills: readonly string[];
    mist: string;
    accent: string;
    textOnScene: string;
  };
  layers: ReadonlyArray<{ kind: SceneLayerKind; depth: number; drift: number }>;
  particles?: { kind: ParticleKind; density: number; wind: number };
  effects?: ReadonlyArray<SceneEffectKind>;
  reactsToVoice?: { target: 'density' | 'glow'; amount: number };
};

export const SCENE_MOTION_CONFIG = {
  crossfadeMs: 4000,
  minSwitchIntervalMs: 10000,
  studioFpsCap: 30,
  desktopFpsCap: 60,
  phoneFpsCap: 30,
  quality: {
    mediumThresholdMs: 36,
    lowThresholdMs: 56,
    sampleWindow: 24,
  },
  voiceEnergyTauMs: 350,
  lightningMinIntervalMs: 6500,
  lightningMaxIntervalMs: 14000,
  lightningFadeMs: 420,
} as const;

export const SCENES: readonly Scene[] = [
  {
    id: 'dawn',
    label: { en: 'Dawn', hi: 'प्रातः' },
    trigger: { timeOfDay: [5, 8] },
    palette: {
      skyTop: '#F3D9B8',
      skyBottom: '#E8B6A0',
      hills: ['#C9A58F', '#A98B7E'],
      mist: '#F6EBDD',
      accent: '#B8923B',
      textOnScene: '#2B2118',
    },
    layers: [
      { kind: 'sky', depth: 0, drift: 0 },
      { kind: 'inkHills', depth: 0.35, drift: 4 },
      { kind: 'mist', depth: 0.6, drift: 9 },
      { kind: 'inkHills', depth: 0.85, drift: 10 },
    ],
    particles: { kind: 'motes', density: 26, wind: 4 },
  },
  {
    id: 'day',
    label: { en: 'Day', hi: 'दिवस' },
    trigger: { timeOfDay: [8, 16] },
    palette: {
      skyTop: '#F1E7D0',
      skyBottom: '#DCE5D3',
      hills: ['#A9B5A0', '#7F9084'],
      mist: '#FFFDF5',
      accent: '#8A9A7B',
      textOnScene: '#2B2118',
    },
    layers: [
      { kind: 'sky', depth: 0, drift: 0 },
      { kind: 'inkHills', depth: 0.35, drift: 5 },
      { kind: 'mist', depth: 0.55, drift: 10 },
      { kind: 'inkHills', depth: 0.85, drift: 12 },
    ],
    particles: { kind: 'motes', density: 22, wind: 6 },
  },
  {
    id: 'dusk',
    label: { en: 'Dusk', hi: 'संध्या' },
    trigger: { timeOfDay: [16, 19] },
    palette: {
      skyTop: '#E6A66B',
      skyBottom: '#7A5C7A',
      hills: ['#6A5470', '#4A3F5C'],
      mist: '#D9B6A0',
      accent: '#B8923B',
      textOnScene: '#F1E7D0',
    },
    layers: [
      { kind: 'sky', depth: 0, drift: 0 },
      { kind: 'inkHills', depth: 0.35, drift: 4 },
      { kind: 'mist', depth: 0.6, drift: 8 },
      { kind: 'inkHills', depth: 0.85, drift: 10 },
    ],
    particles: { kind: 'motes', density: 28, wind: -5 },
  },
  {
    id: 'night',
    label: { en: 'Night', hi: 'रात्रि' },
    trigger: { timeOfDay: [19, 5] },
    palette: {
      skyTop: '#1F2745',
      skyBottom: '#2F3E66',
      hills: ['#232B4D', '#151A33'],
      mist: '#3A4670',
      accent: '#E8D18A',
      textOnScene: '#F1E7D0',
    },
    layers: [
      { kind: 'sky', depth: 0, drift: 0 },
      { kind: 'inkHills', depth: 0.35, drift: 3 },
      { kind: 'mist', depth: 0.6, drift: 7 },
      { kind: 'inkHills', depth: 0.85, drift: 8 },
    ],
    particles: { kind: 'motes', density: 24, wind: 2 },
  },
  {
    id: 'megh-malhar',
    label: { en: 'Megh Malhar', hi: 'मेघ मल्हार' },
    trigger: { raag: 'Megh Malhar' },
    palette: {
      skyTop: '#3A4668',
      skyBottom: '#5B6A8C',
      hills: ['#3E4A68', '#2B3552'],
      mist: '#7E8BA8',
      accent: '#2F8F83',
      textOnScene: '#F1E7D0',
    },
    layers: [
      { kind: 'sky', depth: 0, drift: 0 },
      { kind: 'inkHills', depth: 0.35, drift: 7 },
      { kind: 'mist', depth: 0.6, drift: 14 },
      { kind: 'inkHills', depth: 0.85, drift: 16 },
    ],
    particles: { kind: 'rain', density: 95, wind: -45 },
    effects: ['lightning'],
    reactsToVoice: { target: 'density', amount: 1.5 },
  },
];

export function getSceneById(id: string): Scene {
  return SCENES.find((s) => s.id === id) ?? SCENES[1]!;
}

function matchesHour(range: readonly [number, number], hour: number): boolean {
  const [start, end] = range;
  if (start <= end) {
    return hour >= start && hour < end;
  }
  return hour >= start || hour < end;
}

/**
 * Chooses the active scene id per SCENES.md:
 * 1. Manual raag override (if it has a scene)
 * 2. Matched raag (if it has a scene)
 * 3. Time of day
 */
export function selectSceneId(params: {
  manualRaag: string | null;
  matchedRaag: string | null;
  hour: number;
}): string {
  const targetRaag = params.manualRaag || params.matchedRaag;
  if (targetRaag) {
    const byRaag = SCENES.find(
      (s) => s.trigger.raag?.toLowerCase() === targetRaag.toLowerCase(),
    );
    if (byRaag) {
      return byRaag.id;
    }
  }

  const normalizedHour = ((params.hour % 24) + 24) % 24;
  const byTime = SCENES.find(
    (s) => s.trigger.timeOfDay && matchesHour(s.trigger.timeOfDay, normalizedHour),
  );
  return byTime?.id ?? 'day';
}
