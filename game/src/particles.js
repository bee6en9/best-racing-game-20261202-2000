// EMBER APEX — particles, pooled and capped (dachshund #6: never spawn
// without a limit). Skid marks persist on the asphalt and fade slowly;
// smoke puffs and sparks are short-lived; speed lines are drawn, not stored.

import { PARTICLES } from './config.js';

export class Particles {
  constructor() {
    this.skids = []; // {x1,y1,x2,y2,life} — rear-wheel marks on the asphalt
    this.smoke = []; // {x,y,vx,vy,r,life,max}
    this.sparks = []; // {x,y,vx,vy,life}
    this._lastSkid = new Map(); // car -> last skid anchor
  }

  // Called every step for a drifting car: extend the mark from the rear
  // wheels. One segment per wheel per step, capped by the pool.
  addSkid(car) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const lx = -fy;
    const ly = fx;
    for (const side of [-1, 1]) {
      const wx = car.x - fx * 20 + lx * 11 * side;
      const wy = car.y - fy * 20 + ly * 11 * side;
      const prev = this._lastSkid.get(car.name + side);
      if (prev && Math.hypot(wx - prev.x, wy - prev.y) < 60) {
        this.skids.push({ x1: prev.x, y1: prev.y, x2: wx, y2: wy, life: PARTICLES.skidFadeSeconds });
        if (this.skids.length > PARTICLES.maxSkid) this.skids.splice(0, this.skids.length - PARTICLES.maxSkid);
      }
      this._lastSkid.set(car.name + side, { x: wx, y: wy });
    }
  }

  clearSkidFor(car) {
    this._lastSkid.delete(car.name + -1);
    this._lastSkid.delete(car.name + 1);
  }

  addSmoke(x, y, vx, vy) {
    if (this.smoke.length >= PARTICLES.maxSmoke) this.smoke.shift();
    this.smoke.push({ x, y, vx: vx * 0.3, vy: vy * 0.3, r: 5, life: 0.7, max: 0.7 });
  }

  addSparks(x, y, nx, ny, count = 8) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= PARTICLES.maxSparks) this.sparks.shift();
      const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.2;
      const sp = 120 + Math.random() * 260;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.25 });
    }
  }

  step(dt) {
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const p = this.smoke[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 26 * dt;
      if (p.life <= 0) this.smoke.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }
  }

  drawUnder(ctx) {
    // Skid marks sit on the asphalt, under the cars.
    ctx.strokeStyle = 'rgba(12, 12, 16, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const s of this.skids) {
      ctx.globalAlpha = Math.min(1, s.life / 8);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawOver(ctx) {
    for (const p of this.smoke) {
      const a = (p.life / p.max) * 0.34;
      ctx.fillStyle = `rgba(235, 230, 220, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of this.sparks) {
      ctx.fillStyle = '#FFD76A';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  // Speed lines: streaks past the car when it is properly quick.
  drawSpeedLines(ctx, car) {
    const spd = Math.abs(car.speed);
    if (spd < 380) return;
    const k = Math.min(1, (spd - 380) / 160);
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    ctx.strokeStyle = `rgba(245, 241, 230, ${0.5 * k})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const side = (i % 2 === 0 ? 1 : -1) * (30 + (i * 13) % 50);
      const back = 30 + (i * 29) % 90;
      const x = car.x - fx * back + -fy * side;
      const y = car.y - fy * back + fx * side;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - fx * (18 + k * 30), y - fy * (18 + k * 30));
      ctx.stroke();
    }
  }
}
