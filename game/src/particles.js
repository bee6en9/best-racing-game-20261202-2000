// Particles, all pooled and capped: skid marks, drift smoke, wall sparks and
// speed lines. Nothing here allocates during a race — every pool is created
// once and reused, and each pool has a hard cap so a long slide can never
// grow the frame cost. Skid marks live on the asphalt and fade slowly; smoke
// and sparks are short-lived sprites.

import { PARTICLES } from './config.js';

/** Fresh particle state: four fixed pools plus a trauma value for shake. */
export function createParticles() {
  return {
    skids: [],
    smoke: [],
    sparks: [],
    speedLines: [],
    trauma: 0,
    hitStop: 0,
    hitStopId: 0,
  };
}

/** Lay a skid segment at a wheel: a short dark streak along the heading. */
export function addSkid(particles, x, y, angle, strength) {
  const pool = particles.skids;
  if (pool.length >= PARTICLES.maxSkid) pool.shift();
  pool.push({ x, y, angle, life: 1, strength });
}

/** Puff drift smoke at a rear wheel. */
export function addSmoke(particles, x, y, vx, vy) {
  const pool = particles.smoke;
  if (pool.length >= PARTICLES.maxSmoke) pool.shift();
  pool.push({ x, y, vx: vx * 0.3, vy: vy * 0.3, r: 5, life: 1 });
}

/** Burst of sparks where the car kissed the wall. */
export function addSparks(particles, x, y, count, random) {
  const pool = particles.sparks;
  for (let i = 0; i < count; i += 1) {
    if (pool.length >= PARTICLES.maxSpark) pool.shift();
    const a = random() * Math.PI * 2;
    const sp = 90 + random() * 160;
    pool.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
  }
}

/** Speed lines at the screen edge while flat out, drawn radially. */
export function addSpeedLine(particles, x, y, angle) {
  const pool = particles.speedLines;
  if (pool.length >= PARTICLES.maxSpeedLine) pool.shift();
  pool.push({ x, y, angle, life: 1 });
}

/** Trauma-based shake: hits add trauma, it decays in real time, and the
// offset follows summed sines so it never buzzes like static. */
export function addTrauma(particles, amount) {
  particles.trauma = Math.min(1, particles.trauma + amount);
}

export function shakeOffset(particles, time, maxX, maxY) {
  const s = particles.trauma * particles.trauma;
  if (s <= 0.001) return { x: 0, y: 0 };
  return {
    x: maxX * s * Math.sin(time * 51.7),
    y: maxY * s * Math.sin(time * 69.1),
  };
}

/** Hit-stop: freeze the simulation briefly (tiers: light scrape / hard
// scrape). Only the newest stop owns the restore, so overlapping hits do
// not cut each other short. */
export function hitStop(particles, duration) {
  particles.hitStopId += 1;
  particles.hitStop = Math.max(particles.hitStop, duration);
}

/** Advance all pools one step; skid marks fade slowly, the rest fast. */
export function stepParticles(particles, dt) {
  for (const s of particles.skids) s.life -= dt * 0.14;
  particles.skids = particles.skids.filter((s) => s.life > 0);
  for (const p of particles.smoke) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += 26 * dt;
    p.life -= dt * 1.6;
  }
  particles.smoke = particles.smoke.filter((p) => p.life > 0);
  for (const p of particles.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt * 2.6;
  }
  particles.sparks = particles.sparks.filter((p) => p.life > 0);
  for (const l of particles.speedLines) l.life -= dt * 2.2;
  particles.speedLines = particles.speedLines.filter((l) => l.life > 0);
  particles.trauma = Math.max(0, particles.trauma - 1.4 * dt);
  if (particles.hitStop > 0) particles.hitStop -= dt;
}
