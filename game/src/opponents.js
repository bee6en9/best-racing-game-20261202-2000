// EMBER APEX — opponent AI.
// Layers, per the game-ai skill: perceive (progress + curvature ahead,
// written once per step) -> decide (target speed + steering intent) ->
// steer (a velocity via the shared car physics). No raycasts, no path
// search: the track IS the path, so the AI follows the centreline with a
// speed-scaled lookahead and brakes for curvature ahead. Rubber-banding
// keeps the field tight (criterion 2): an AI far ahead eases off, one far
// behind gets a boost — never enough to feel like cheating, and the player
// gets the same catch-up assist when last.

import { AI, RACE, CAR } from './config.js';

export class Opponent {
  constructor(car, driver) {
    this.car = car;
    this.driver = driver;
    this.targetSpeed = 0;
    this.reaction = 0; // small per-driver delay so they don't all brake as one
  }

  // Steer toward a point on the centreline ahead; brake when the corner
  // ahead is tight. playerTotal is the player's race distance, for the
  // rubber band.
  step(dt, track, playerTotal) {
    const car = this.car;
    const look = (70 + Math.abs(car.speed) * 0.42) * this.driver.look;
    const ahead = track.pointAt(car.progress + look);
    const dx = ahead.x - car.x;
    const dy = ahead.y - car.y;
    const wantAngle = Math.atan2(dy, dx);
    let diff = wantAngle - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    car.steerTarget = Math.max(-1, Math.min(1, diff * 2.4));

    // Target speed from curvature 90px and 200px ahead: hairpins force a
    // real slowdown, sweepers only a lift. This is what makes corners
    // reward early braking for the player too.
    const cNear = track.curvatureAhead(car.progress, 90);
    const cFar = track.curvatureAhead(car.progress, 200);
    const c = Math.max(cNear, cFar * 0.8);
    let target = CAR.maxSpeed;
    if (c > 0.055) target = RACE.cornerSpeedHairpin;
    else if (c > 0.028) target = RACE.cornerSpeedSweep;
    else if (c > 0.012) target = CAR.maxSpeed * 0.82;

    // Rubber band: gap in race distance to the player.
    const gap = playerTotal - car.totalProgress;
    let band = 1;
    if (gap > AI.rubberBandNear) band = 1 + Math.min(AI.rubberBandGain, (gap - AI.rubberBandNear) / 4000);
    else if (gap < -AI.rubberBandNear) band = 1 - Math.min(AI.rubberBandGain, (-gap - AI.rubberBandNear) / 4000);
    band = Math.max(AI.minGapSlow, Math.min(AI.maxGapBoost, band));
    target = target * this.driver.skill * band;

    this.targetSpeed = target;
    const spd = Math.abs(car.speed);
    if (spd < target) {
      car.throttle = 1;
      car.brake = false;
    } else {
      car.throttle = 0;
      car.brake = spd > target + 25;
    }
    car.handbrake = false;
    // A touch of drift on the hairpin entry so the AI visibly slides too.
    if (c > 0.06 && spd > 300) car.handbrake = true;
    car.step(dt, track);
  }
}

// Player catch-up assist (hidden favour): when the player is last by more
// than a straight, a small top-speed bonus. Never shown, never announced.
export function playerAssist(player, cars, track) {
  const ahead = cars.filter((c) => c !== player && c.totalProgress > player.totalProgress);
  if (ahead.length === 3) {
    const nearest = Math.min(...ahead.map((c) => c.totalProgress - player.totalProgress));
    if (nearest > 420) return 1.05;
  }
  return 1;
}
