// EMBER APEX — car physics.
// Arcade bicycle model with a velocity vector: the heading steers, the
// velocity lags behind it, and lateral grip decides how much slide survives.
// Fixed timestep only (main.js calls step(1/60)); render interpolates.
// Dachshund rules applied here: gradual accel + steering inertia (smooth
// control), a handbrake drift that keeps speed, and a player hitbox
// slightly smaller than the visual (hidden favour).

import { CAR, TRACK } from './config.js';

export class Car {
  constructor(opts) {
    this.x = opts.x;
    this.y = opts.y;
    this.angle = opts.angle; // heading, radians
    this.color = opts.color;
    this.name = opts.name || 'CAR';
    this.number = opts.number || 1;
    this.isPlayer = !!opts.isPlayer;
    this.shape = opts.shape || 'wedge'; // wedge | dart | arrow | brick
    this.vx = 0;
    this.vy = 0;
    this.speed = 0; // forward speed along heading
    this.drifting = false;
    this.offTrack = false;
    this.braking = false;
    this.steer = 0; // -1..1, smoothed
    this.steerTarget = 0;
    this.throttle = 0;
    this.brake = false;
    this.handbrake = false;
    this.wallHit = 0; // 0..1 impact strength this step (render/audio read it)
    this.progress = 0; // distance along track
    this.trackIndex = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
    this.totalProgress = 0; // lap * trackLength + progress
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevAngle = this.angle;
  }

  // Place the car on the track at a distance, offset laterally, facing along
  // the centreline. Used for the grid and for staged screenshots.
  placeOnTrack(track, dist, lateral, speed = 0) {
    const s = track.pointAt(dist);
    const nx = -s.ty;
    const ny = s.tx;
    this.x = s.x + nx * lateral;
    this.y = s.y + ny * lateral;
    this.angle = s.angle;
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevAngle = this.angle;
    this.speed = speed;
    this.vx = Math.cos(this.angle) * speed;
    this.vy = Math.sin(this.angle) * speed;
    this.progress = ((dist % track.length) + track.length) % track.length;
    this.trackIndex = track.nearestIndex(this.x, this.y, 0);
    this.totalProgress = this.progress;
  }

  step(dt, track) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevAngle = this.angle;
    this.wallHit = 0;

    // Steering: smooth toward the target (inertia, never on/off stiff),
    // and less effective the faster the car goes.
    const steerRate = 6.5;
    this.steer += (this.steerTarget - this.steer) * Math.min(1, steerRate * dt);
    const spd = Math.hypot(this.vx, this.vy);
    const steerAuthority = CAR.steerRate * (1 - CAR.steerSpeedFalloff * Math.min(1, spd / CAR.maxSpeed));
    this.angle += this.steer * steerAuthority * dt * (this.speed >= 0 ? 1 : -1) * (spd > 12 ? 1 : spd / 12);

    // Forward speed along the heading.
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    let fwd = this.vx * fx + this.vy * fy;
    if (this.throttle > 0) fwd += CAR.accel * this.throttle * dt;
    if (this.brake) {
      fwd -= (fwd > 0 ? CAR.brake : CAR.reverseAccel) * dt;
      if (fwd < -CAR.maxReverse) fwd = -CAR.maxReverse;
    }
    if (this.throttle <= 0 && !this.brake) fwd -= fwd * CAR.drag * dt;

    // Lateral velocity: grip pulls it toward the heading; handbrake (or a
    // hard steer at speed) drops the grip so the tail steps out.
    const lx = -fy;
    const ly = fx;
    let lat = this.vx * lx + this.vy * ly;
    const wantDrift = this.handbrake && spd > 140;
    this.drifting = wantDrift || Math.abs(lat) > 130;
    const grip = this.offTrack ? CAR.offTrackGrip : (wantDrift ? CAR.driftGrip : CAR.grip);
    lat -= lat * Math.min(1, grip * dt);

    // Off-track: slower top speed, extra drag.
    const maxFwd = this.offTrack ? CAR.offTrackMax : CAR.maxSpeed;
    if (fwd > maxFwd) fwd -= (fwd - maxFwd) * Math.min(1, (this.offTrack ? CAR.offTrackDrag : 2.2) * dt);

    this.vx = fx * fwd + lx * lat;
    this.vy = fy * fwd + ly * lat;
    this.speed = fwd;
    this.braking = this.brake || (this.throttle <= 0 && fwd > 60);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Track limits: distance from the centreline decides off-track and wall.
    const p = track.progressAt(this.x, this.y, this.trackIndex);
    this.progress = p.dist;
    this.trackIndex = p.index;
    const latOff = track.lateral(this.x, this.y, this.trackIndex);
    this.offTrack = Math.abs(latOff) > TRACK.halfWidth;
    const wallAt = TRACK.halfWidth + 10;
    if (Math.abs(latOff) > wallAt) {
      // Push back toward the centreline: the push direction is OPPOSITE
      // the lateral offset (an inverted sign here pushes the car OUT of
      // the track instead of back in — that bug let cars escape).
      const s = track.samples[this.trackIndex];
      const sign = Math.sign(latOff);
      const px = s.ty * sign;
      const py = -s.tx * sign;
      const over = Math.abs(latOff) - wallAt;
      this.x += px * over;
      this.y += py * over;
      // Kill the outward velocity component (outward = -push direction).
      const vOut = -(this.vx * px + this.vy * py);
      if (vOut > 0) {
        this.vx += px * vOut * (1 + CAR.wallBounce);
        this.vy += py * vOut * (1 + CAR.wallBounce);
        this.wallHit = Math.min(1, vOut / 320);
        this.speed *= 0.82;
      }
    }
    // Keep inside the field.
    this.x = Math.max(24, Math.min(1256, this.x));
    this.y = Math.max(24, Math.min(696, this.y));
  }

  // Interpolated render pose between the previous and current step.
  renderPose(alpha) {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
      angle: this.prevAngle + (this.angle - this.prevAngle) * alpha,
    };
  }
}

// Circle separation between cars (simple, cheap, keeps the field from
// overlapping in a battle). Positional + a small speed exchange.
export function separateCars(cars) {
  const r = 30;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < r) {
        const push = (r - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // The faster car loses a little, the slower gains a little: contact
        // reads as a bump, not a glue.
        const av = Math.hypot(a.vx, a.vy);
        const bv = Math.hypot(b.vx, b.vy);
        if (av > bv + 40) {
          a.speed *= 0.97;
          b.speed *= 1.01;
        } else if (bv > av + 40) {
          b.speed *= 0.97;
          a.speed *= 1.01;
        }
      }
    }
  }
}
