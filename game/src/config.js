// EMBER APEX — tuning + palette tokens.
// One source of truth for every number the game balances on and every colour
// it paints with. Nothing else in the game hard-codes a colour or a magic
// physics constant: they all read from here, so a tune is one edit.
// (Hallmark floor, adapted for canvas: all colours and faces pass through
// these tokens; no literal colour past this block.)

export const TOKENS = {
  // Desert-dusk world: warm sand, terracotta runoff, deep slate asphalt.
  sand: '#E3C489',
  sandDark: '#D3AF6E',
  scrub: '#8A9A5B',
  scrubDark: '#6E7D47',
  dirt: '#B98A4E',
  asphalt: '#2E3138',
  asphaltLight: '#3A3E46',
  line: '#F5F1E6',
  curbRed: '#E5484D',
  curbWhite: '#F5F1E6',
  // Cars: ember orange player, cyan / magenta / yellow rivals.
  player: '#FF7A1A',
  rivalCyan: '#19B8C4',
  rivalMagenta: '#E14D8B',
  rivalYellow: '#FFC21A',
  // HUD chrome: quiet dark panels, one accent (ember), paper text.
  hudBg: 'rgba(16, 18, 24, 0.78)',
  hudText: '#F5F1E6',
  hudMuted: '#B9B4A6',
  accent: '#FF7A1A',
  good: '#7BD88A',
  bad: '#E5484D',
  // Type: one family for the whole game (system face, no download).
  face: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

export const TRACK = {
  width: 76, // asphalt width in px
  halfWidth: 38,
  // Closed-loop control points, clockwise from the start straight.
  // Shape: long bottom straight, tight right hairpin, top straight with an
  // S-chicane, sweeping left hairpin. The silhouette reads at a glance.
  points: [
    [190, 600], [950, 600], [1120, 560], [1160, 430], [1090, 300],
    [900, 288], [800, 350], [700, 350], [600, 288], [430, 275], [250, 295],
    [155, 420], [160, 540],
  ],
  samples: 1200,
  laps: 3,
};

export const CAR = {
  length: 54, // big on a 1280x720 field: reads at 768x480 contact-sheet size
  width: 28,
  hitRadius: 15, // player hitbox slightly smaller than the visual (hidden favour)
  accel: 430, // px/s^2
  brake: 760,
  reverseAccel: 260,
  maxSpeed: 545, // px/s on asphalt
  offTrackMax: 250,
  maxReverse: 140,
  steerRate: 2.9, // rad/s at low speed, scaled down with speed
  steerSpeedFalloff: 0.55,
  grip: 8.5, // lateral velocity decay per second on asphalt
  driftGrip: 2.2, // lateral decay while handbraking
  offTrackGrip: 4.5,
  drag: 0.35, // 1/s speed decay at full throttle off
  offTrackDrag: 1.6,
  wallBounce: 0.55,
};

export const AI = {
  // Per-driver skill: target-speed factor and lookahead, so the field
  // drives differently instead of four copies of one line.
  drivers: [
    { name: 'CYAN', color: TOKENS.rivalCyan, skill: 1.0, look: 1.0 },
    { name: 'MAGENTA', color: TOKENS.rivalMagenta, skill: 0.97, look: 0.92 },
    { name: 'YELLOW', color: TOKENS.rivalYellow, skill: 0.94, look: 0.85 },
  ],
  rubberBandNear: 250, // px of race distance: inside this, no adjustment
  rubberBandGain: 0.09, // up to +-9% target speed when far ahead/behind
  maxGapBoost: 1.1,
  minGapSlow: 0.9,
};

export const RACE = {
  countdownSeconds: 3,
  lapCount: 3,
  // Speed (px/s) the AI aims for on straights vs the tightest hairpins.
  cornerSpeedHairpin: 235,
  cornerSpeedSweep: 380,
};

export const FEEL = {
  // game-feel tiers: trauma^2 shake, hit-stop only for hard wall hits.
  traumaWallLight: 0.25,
  traumaWallHard: 0.6,
  traumaDrift: 0.08,
  hitStopHardSeconds: 0.07,
  shakeDecay: 1.4,
  maxShakePx: 11,
};

export const PARTICLES = {
  maxSkid: 700, // pooled skid-mark segments
  maxSmoke: 110,
  maxSparks: 90,
  skidFadeSeconds: 26,
};

export const FIELD = { w: 1280, h: 720 };
