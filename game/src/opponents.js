// Rival AI: each rival steers toward a look-ahead point on the racing line,
// brakes for corners it can see coming, and runs its own rubber-band so the
// field stays bunched — a rival far ahead of the player backs off, one far
// behind finds pace. The same steering core drives the player's autopilot
// in the screenshot staging, so staged frames show a real race, not a pose.
//
// Perception is cheap on purpose: the AI reads the centreline it already
// knows, never raycasts, and repaths (picks a new look-ahead) every step
// from the same sampled track the player uses.

import { RIVAL, RUBBER } from './config.js';
import { cornerSpeedLimit, brakingDistance, gridSlot, pointAt } from './track.js';
import { createCar, clampSpeed } from './car.js';

const LOOKAHEAD = 55;
const SEPARATION = 34;

/** Build the three rivals on the back grid slots. */
export function createRivals(track, random) {
  const names = ['NOVA', 'KITE', 'VESPER'];
  const colors = ['rivalCyan', 'rivalTeal', 'rivalMagenta'];
  const rivals = [];
  for (let i = 0; i < 3; i += 1) {
    const slot = gridSlot(track, i + 1);
    const car = createCar(slot, track, {
      accel: RIVAL.accel[i],
      brake: 620,
      reverseMax: 120,
      topSpeed: RIVAL.topSpeed[i],
      offTrackTop: 185,
      grip: RIVAL.grip,
      steerRate: RIVAL.steerRate,
      driftSteerRate: 3.2,
      halfLength: 12,
      halfWidth: 6.5,
      drawLength: 30,
      drawWidth: 17,
    });
    car.name = names[i];
    car.colorKey = colors[i];
    // Small seeded skill wobble so the three rivals do not drive identically.
    car.skill = 0.94 + random() * 0.1;
    car.wobble = random() * Math.PI * 2;
    rivals.push(car);
  }
  return rivals;
}

/** Rubber-band factor for a rival, from its gap to the player in px of track.
 * gap = player progress minus rival progress: negative means the rival is
 * ahead of the player (slow it down), positive means it trails (let it catch up). */
export function rubberFactor(gapToPlayer) {
  if (gapToPlayer < -RUBBER.aheadGap) return RUBBER.slowFactor;
  if (gapToPlayer > RUBBER.behindGap) return Math.min(RUBBER.maxBoost, RUBBER.catchFactor);
  return 1;
}

/** Steer a car toward a look-ahead point on the centreline. Returns the
// input the car physics understands, so AI and autopilot share one driver. */
export function steerToward(car, targetX, targetY, topSpeed, dt) {
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  return {
    throttle: car.forward < topSpeed ? 1 : 0,
    brake: 0,
    steer,
    drift: false,
  };
}

/** One AI step: pick a target, brake for the corner ahead, mind the car in
// front, and keep a little separation from its neighbours. */
export function stepRival(car, rivals, player, track, time, dt, events) {
  const ahead = pointAt(track, car.trackIndex + LOOKAHEAD);
  // A touch of wobble on the racing line so rivals look alive, not railed.
  const wob = Math.sin(time * 0.9 + car.wobble) * 10;
  const tx = ahead.x + Math.cos(ahead.angle + Math.PI / 2) * wob;
  const ty = ahead.y + Math.sin(ahead.angle + Math.PI / 2) * wob;

  // Corner speed: slow for the bend that is coming, not the one already here.
  // Only the corner inside braking distance matters — a hairpin half a lap
  // away must not cap the straight.
  let top = car.tuning.topSpeed * car.skill;
  const cs = cornerSpeedLimit(track, car.trackIndex, 260, car.tuning.steerRate);
  if (cs.limit < top && cs.distancePx <= Math.max(60, brakingDistance(car.forward, cs.limit, car.tuning.brake))) {
    top = cs.limit;
  }
  // Rubber-band against the player so the field never strings out.
  const gap = playerProgress(player) - playerProgress(car);
  top *= rubberFactor(gap);

  const input = steerToward(car, tx, ty, top, dt);

  // Do not rear-end the car directly ahead: lift off when closing in.
  for (const other of rivals) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < SEPARATION && d > 0.01) {
      const aheadOf = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (aheadOf > 0 && car.forward > other.forward) input.throttle = 0;
      // Nudge sideways away from a neighbour that is too close.
      const side = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
      input.steer += side > 0 ? -0.35 : 0.35;
    }
  }
  input.steer = Math.max(-1, Math.min(1, input.steer));
  return input;
}

/** Progress in px of track travelled this race (laps * length + position). */
export function playerProgress(car) {
  return (car.lap || 0) * (car.trackLength || 0) + (car.progress || 0);
}

export { clampSpeed };
