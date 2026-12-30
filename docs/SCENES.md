# Scenes

A scene is a data object in `src/config/scenes.ts`. The scene engine reads it and draws it.
Adding or changing a scene must not need engine changes.

## Shape (starting point)
```ts
type Scene = {
  id: string;                          // 'megh-malhar'
  label: { en: string; hi: string };
  trigger: { timeOfDay?: [number, number]; raag?: string };   // hours, or a raag id
  palette: { skyTop: string; skyBottom: string; hills: string[]; mist: string; accent: string };
  layers: Array<{ kind: 'inkHills' | 'mist' | 'sky'; depth: number; drift: number }>;
  particles?: { kind: 'rain' | 'motes' | 'petals' | 'fireflies'; density: number; wind: number };
  effects?: Array<'lightning' | 'moon' | 'sun' | 'peacock' | 'diyas'>;
  reactsToVoice?: { target: 'density' | 'glow'; amount: number };
  ambientSound?: string;               // optional, off by default
};
```

## Choosing a scene
1. Studio raag manually chosen: that raag's scene.
2. Raag matched (status `matched`): that raag's scene, if one exists.
3. Otherwise (Free Flow, Listening, or no scene for the raag): by local hour.
Switches cross-fade over 4 s. Never switch more often than every 10 s.

## Time of day [MVP]
| Scene | Local hours |
|---|---|
| dawn | 5 to 8 |
| day | 8 to 16 |
| dusk | 16 to 19 |
| night | 19 to 5 |

Boundaries are blended, not hard.

## Raag scenes
| Scene | Look | Status |
|---|---|---|
| megh-malhar | storm clouds, rain, distant lightning, teal peacock accents; rain gets heavier with energy | [MVP] |
| bhairav | dawn mist, rising sun, birds | [Later] |
| yaman | dusk, lamps, moon, falling jasmine | [Later] |
| deepak | embers, diyas | [Later] |
| malkauns | deep night, stars, fireflies | [Later] |
| basant | spring petals, yellow fields | [Later] |

## Building the look
- Prefer generated ink-wash (layered noise, soft edges) over illustrated backgrounds. It needs
  few assets and matches the Wasli paper.
- Small motifs (peacock, moon, lotus) can be flat-pigment illustrations, added later.
- Draw hills and mist once to offscreen canvases at load, then drift them; do not re-run
  expensive shaders every frame.

## Content (data, not code)
- `src/content/facts.json`: `{ id, text_en, text_hi?, source, verified }`. The daily fact is
  `facts[dayOfYear % facts.length]`, showing only `verified: true` items.
- `src/content/raagTimes.json`: raag suggestions by time of day, labelled "according to tradition".
- **Agents must not write or invent musical facts.** Leave 3 placeholder items with
  `verified: false` for me to replace.