// EMBER CIRCUIT — tuning numbers and the palette, in one place so the feel
// can be retuned without touching the physics or the renderer.
export const FIELD = { width: 1280, height: 720 };

// Fixed simulation step: the world always advances in 1/60 s slices.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;

// Player car handling. Speeds are px/s on the 1280x720 field; the HUD shows
// km/h at roughly speed * 0.55 so a flat-out straight reads ~230 km/h.
export const PLAYER = {
  accel: 340,
  brake: 620,
  reverseMax: 120,
  topSpeed: 355,
  offTrackTop: 150,
  grip: 7.5,
  driftGrip: 2.4,
  steerRate: 2.55,
  driftSteerRate: 3.35,
  // The player's hitbox is deliberately a touch smaller than the drawn body
  // (hidden favouritism): walls forgive a few pixels of contact.
  halfLength: 12,
  halfWidth: 6.5,
  drawLength: 30,
  drawWidth: 17,
};

// Rival cars: same physics, per-driver skill and top speed.
export const RIVAL = {
  topSpeed: [330, 322, 314],
  accel: [300, 292, 284],
  grip: 7.0,
  steerRate: 2.6,
};

// Rubber-banding: a rival ahead of the player loses pace, one behind gains
// it, so the field stays bunched for the whole race. Gaps in px of track.
export const RUBBER = {
  aheadGap: 700,
  behindGap: 700,
  slowFactor: 0.9,
  catchFactor: 1.12,
  maxBoost: 1.18,
};

// Juice: trauma-based shake and hit-stop tiers (light scrape / hard scrape).
export const FEEL = {
  shakeDecay: 1.4,
  maxShakeX: 13,
  maxShakeY: 9,
  hitStopLight: 0.035,
  hitStopHard: 0.09,
  scrapeCooldown: 0.45,
};

// Particle pools: hard caps so a long drift can never spawn unbounded work.
export const PARTICLES = {
  maxSkid: 420,
  maxSmoke: 90,
  maxSpark: 70,
  maxSpeedLine: 26,
};

// Countdown lights before the green flag.
export const COUNTDOWN = { lights: 3, lightTime: 0.62, goTime: 0.9 };

export const BEST_KEY = 'ember-circuit-best-ms';

export const PALETTE = {
  grassA: '#3f8f3a',
  grassB: '#357a32',
  grassPatch: '#2f6e2d',
  runoff: '#c9b18a',
  asphalt: '#3a3d46',
  asphaltEdge: '#2c2f37',
  curbRed: '#d8402f',
  curbWhite: '#f2ede2',
  centreLine: '#e8e4d2',
  startWhite: '#f5f2e8',
  startBlack: '#15161a',
  tyre: '#1c1e24',
  tyreMark: '#2e323c',
  tree: '#1f5c26',
  treeLight: '#2f7a33',
  grandstand: '#8a5a2e',
  grandstandRoof: '#b0703a',
  hudPanel: 'rgba(12, 14, 20, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffb02e',
  player: '#ff7a1a',
  playerDark: '#c24e00',
  rivalCyan: '#19c8e8',
  rivalTeal: '#2fd6a3',
  rivalMagenta: '#e84fd0',
  smoke: 'rgba(235,235,235,0.55)',
  spark: '#ffd94d',
};
