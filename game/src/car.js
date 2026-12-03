// Player car physics: velocity lives in world space and the heading turns
// underneath it. Steering at speed makes the velocity point sideways to the
// heading — that sideways component is the slide — and lateral grip bleeds
// it back toward the heading. The handbrake drops the grip, so the tail
// steps out and the car lays skid marks and smoke.
//
// The wall is the track tube: distance from the centreline past the asphalt
// edge plus the car's half-width is a scrape — the car is pushed back onto
// the asphalt, loses the velocity that points into the wall, and reports an
// impact tier for the juice layer.

import { PLAYER } from './config.js';
import { nearestIndex, lateralOffset, pointAt } from './track.js';

/** Fresh car state at a grid slot. */
export function createCar(slot, track, tuning) {
  const grid = { x: slot.x, y: slot.y, angle: slot.angle };
  return {
    x: grid.x,
    y: grid.y,
    angle: grid.angle,
    // World-space velocity; forward/lateral are derived from it each step.
    vx: 0,
    vy: 0,
    speed: 0,
    forward: 0,
    lateral: 0,
    trackIndex: 0,
    trackDist: 0,
    offTrack: false,
    scraping: false,
    drifting: false,
    // Coyote time: a few frames of steering grace after the car leaves the
    // asphalt, so a clip of the grass does not instantly kill a turn-in.
    coyote: 0,
    scrapeTimer: 0,
    tuning,
  };
}

/**
 * Advance one fixed step. `input` is { throttle, brake, steer, drift } with
 * steer in [-1, 1]. Returns an event bag the race layer turns into juice:
 * { scraped: 0|1|2, driftAmount, offTrack }.
 */
export function stepCar(car, input, dt, track, events) {
  const t = car.tuning;
  const wasOff = car.offTrack;
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);

  // --- longitudinal: throttle and brake push along the heading ---
  let forward = car.vx * hx + car.vy * hy;
  if (input.throttle > 0) forward += t.accel * dt;
  if (input.brake > 0) {
    if (forward > 8) forward -= t.brake * dt;
    else forward -= t.accel * 0.55 * dt; // reversing out of a stop
  }
  // Rolling drag, so lift-off slows the car.
  forward -= forward * 0.32 * dt;
  forward -= Math.sign(forward) * 6 * dt;
  // Soft top speed: the engine simply stops pulling past it.
  if (forward > t.topSpeed) forward = t.topSpeed;

  // --- steering: bites with speed, capped by the car's top speed ---
  const speedFactor = Math.min(1, Math.abs(forward) / 130);
  const steerRate = input.drift ? t.driftSteerRate : t.steerRate;
  const dir = forward >= 0 ? 1 : -1;
  car.angle += input.steer * steerRate * speedFactor * dir * dt;

  // --- rebuild the velocity from the new heading: the old velocity now
  // has a sideways component, which is the slide. `forward` already carries
  // this step's throttle/brake, so it is kept, not recomputed. ---
  const nx = -Math.sin(car.angle);
  const ny = Math.cos(car.angle);
  const nhx = Math.cos(car.angle);
  const nhy = Math.sin(car.angle);
  let lateral = car.vx * nx + car.vy * ny;
  // Lateral grip bleeds the slide away; the handbrake loosens the grip.
  const grip = input.drift ? t.driftGrip : t.grip;
  lateral *= Math.max(0, 1 - grip * dt);
  car.drifting = input.drift && Math.abs(forward) > 150 && Math.abs(lateral) > 20;

  car.vx = nhx * forward + nx * lateral;
  car.vy = nhy * forward + ny * lateral;
  car.forward = forward;
  car.lateral = lateral;
  car.speed = Math.hypot(car.vx, car.vy);

  // --- integrate ---
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- track position ---
  const near = nearestIndex(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.trackDist = near.dist;
  const off = near.dist > track.halfWidth - 4;
  car.offTrack = off;
  if (off) {
    if (car.coyote <= 0) {
      // Grass and runoff: heavy drag and a lower top speed.
      const drag = 1 - 1.6 * dt;
      car.vx *= drag;
      car.vy *= drag;
      forward = car.vx * nhx + car.vy * nhy;
      if (forward > t.offTrackTop) {
        const scale = t.offTrackTop / Math.max(1, forward);
        car.vx *= scale;
        car.vy *= scale;
      }
      car.forward = forward;
      car.speed = Math.hypot(car.vx, car.vy);
    }
    car.coyote = Math.max(0, car.coyote - dt);
  } else {
    car.coyote = 0.14;
  }

  // --- wall scrape: the tube's edge is a soft wall ---
  const wallAt = track.halfWidth + t.halfLength * 0.55;
  car.scraping = false;
  if (near.dist > wallAt) {
    const p = pointAt(track, near.index);
    const lat = lateralOffset(track, near.index, car.x, car.y);
    const wx = -Math.sin(p.angle) * Math.sign(lat);
    const wy = Math.cos(p.angle) * Math.sign(lat);
    // Push the car back onto the asphalt edge.
    const over = near.dist - wallAt;
    car.x -= wx * over;
    car.y -= wy * over;
    // Kill the velocity component that points into the wall, keep the rest.
    const intoWall = car.vx * wx + car.vy * wy;
    const impact = Math.abs(intoWall);
    // Always nudge the heading toward the track tangent while scraping, so
    // the car slides along the wall instead of grinding into it at a crawl.
    let diff = p.angle - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.angle += Math.max(-1, Math.min(1, diff)) * 2.2 * dt;
    if (impact > 24) {
      car.vx -= wx * intoWall * 0.55;
      car.vy -= wy * intoWall * 0.55;
      car.forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
      car.speed = Math.hypot(car.vx, car.vy);
      car.scraping = true;
      if (car.scrapeTimer <= 0) {
        events.scraped = impact > 150 ? 2 : 1;
        car.scrapeTimer = 0.45;
      }
    } else {
      car.vx -= wx * intoWall * 0.3;
      car.vy -= wy * intoWall * 0.3;
    }
  }
  car.scrapeTimer = Math.max(0, car.scrapeTimer - dt);

  if (car.offTrack && !wasOff) events.leftTrack = true;
  if (!car.offTrack && wasOff) events.backOnTrack = true;
  if (car.drifting) events.driftAmount = Math.abs(car.lateral);
  return car;
}

/** Clamp helper shared by the AI: keep a speed inside its own top speed. */
export function clampSpeed(car, top) {
  if (car.forward > top) car.forward = top;
  if (car.forward < -120) car.forward = -120;
}
