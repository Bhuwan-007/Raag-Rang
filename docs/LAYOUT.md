# Layout (rough, edit freely)

## Screens
1. **Welcome:** name, one line about the app, "Start".
2. **Calibrate:** mic permission, Voice or Instrument, hold or pluck Sa (or pick it manually),
   detected Sa, retry or continue. Tip: use headphones if playing with a tanpura.
3. **Studio:** the main screen.
4. **Finish:** final painting, signature, export, start again.
5. **Wall** (v3): paintings grouped by raag.

## Studio, desktop
    +------------------------------------------+
    | Logo       Listening... [change]  Sa: C#3 |
    +------------------------------------------+
    |                                          |
    |             CANVAS (largest)             |
    |                                          |
    +------------------------------------------+
    |  [Recalibrate]  [ Start/Pause ]  [Finish]|
    +------------------------------------------+

## Studio, mobile
Canvas fills the screen; slim top bar; controls in a bottom bar.

## Raag label
"Listening...", then "Closest to Raag Bhupali" or "Free Flow". Calm, no spinner or percentage.
Tapping [change] lets the user pick a raag or return to auto.

## States to handle
Mic denied, no mic, noisy room, silence (gentle hint), unsupported browser.