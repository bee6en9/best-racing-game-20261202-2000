// EMBER APEX — the circuit.
// A closed Catmull-Rom spline through the control points in config.js,
// sampled densely once at load. Everything else (cars, AI, laps, minimap,
// brake zones) talks to the track through distance-along-track, never raw
// coordinates, so the shape can change without touching the rest.

import { TRACK, TOKENS } from './config.js';
import { mulberry32, range } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(seed = 20261203) {
    const pts = TRACK.points;
    const n = pts.length;
    let raw = [];
    // Sample each spline segment; closed loop, so p3 wraps around.
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const steps = Math.floor(TRACK.samples / n);
      for (let s = 0; s < steps; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / steps));
      }
    }
    // Start/finish belongs in the middle of the bottom straight (x ~640),
    // not in a corner: the grid, the gantry and the cars sit centre-frame
    // on the cover instead of bunched in a corner.
    {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < raw.length; i++) {
        const d = (raw[i][0] - 640) * (raw[i][0] - 640) + (raw[i][1] - 600) * (raw[i][1] - 600);
        if (d < bd) { bd = d; best = i; }
      }
      raw = raw.slice(best).concat(raw.slice(0, best));
    }
    // Cumulative distance + tangent + curvature per sample.
    this.samples = raw.map((p, i) => {
      const q = raw[(i + 1) % raw.length];
      const prev = raw[(i - 1 + raw.length) % raw.length];
      const dx = q[0] - prev[0];
      const dy = q[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      return { x: p[0], y: p[1], tx: dx / len, ty: dy / len, angle: Math.atan2(dy, dx), dist: 0, curv: 0 };
    });
    let d = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.samples.length];
      d += Math.hypot(b.x - a.x, b.y - a.y);
      a.dist = d;
    }
    this.length = d;
    // Curvature: angle change per metre, smoothed over a small window.
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[(i - 4 + this.samples.length) % this.samples.length];
      const b = this.samples[(i + 4) % this.samples.length];
      let da = b.angle - a.angle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      this.samples[i].curv = Math.abs(da) / 8;
    }
    this.halfW = TRACK.halfWidth;
    this._findBrakeZones();
    this._scatterDecor(seed);
  }

  // The two tightest corners (right hairpin, left hairpin) and the S-chicane:
  // brake chevrons go on the asphalt 170px and 110px before each entry.
  _findBrakeZones() {
    const zones = [];
    const n = this.samples.length;
    // Right hairpin: tightest curvature with x > 1000. Left: x < 300.
    let right = 0;
    let left = 0;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      if (s.x > 1000 && s.curv > this.samples[right].curv) right = i;
      if (s.x < 300 && s.curv > this.samples[left].curv) left = i;
    }
    for (const entry of [right, left]) {
      // Sample indices must be integers: the px->sample conversion is a
      // float, and a fractional index reads undefined from the array.
      zones.push({ at: Math.round((entry - 170 / this.length * n + n) % n), kind: 'brake' });
      zones.push({ at: Math.round((entry - 110 / this.length * n + n) % n), kind: 'brake' });
    }
    this.brakeZones = zones;
    this.hairpinRight = right;
    this.hairpinLeft = left;
  }

  // Deterministic decoration: scrub bushes, tyre stacks and trees, kept off
  // the asphalt (min distance halfW + 34) and inside the field.
  _scatterDecor(seed) {
    const rng = mulberry32(seed);
    this.bushes = [];
    this.tyres = [];
    this.trees = [];
    const tryPlace = (list, count, rMin, rMax) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard++ < 400) {
        const x = range(rng, 40, 1240);
        const y = range(rng, 40, 680);
        // Full scan (no hint): a local search around index 0 would measure
        // the distance to the wrong part of the track and let decor land
        // on the asphalt.
        const idx = this.nearestIndex(x, y);
        const s = this.samples[idx];
        if (Math.hypot(x - s.x, y - s.y) < this.halfW + 34) continue;
        // Keep the start straight's gantry sightline clear.
        if (y > 560 && y < 640 && x > 380 && x < 900) continue;
        list.push({ x, y, r: range(rng, rMin, rMax), a: rng() * Math.PI * 2 });
        placed++;
      }
    };
    tryPlace(this.bushes, 90, 7, 16);
    tryPlace(this.tyres, 16, 9, 12);
    tryPlace(this.trees, 12, 13, 19);
    // Grandstands: fixed, along the start straight and the top straight.
    this.stands = [
      { x: 400, y: 668, w: 220, h: 26, rows: 3 },
      { x: 760, y: 668, w: 220, h: 26, rows: 3 },
      { x: 470, y: 212, w: 200, h: 22, rows: 3 },
    ];
  }

  // Nearest sample index to (x, y); hint seeds a local search, full scan
  // when no hint (placement / first frame).
  nearestIndex(x, y, hint) {
    const n = this.samples.length;
    if (hint === undefined || hint === null) {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < n; i += 2) {
        const s = this.samples[i];
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    let best = hint;
    let bd = Infinity;
    for (let k = -40; k <= 40; k++) {
      const i = (hint + k + n) % n;
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // Distance along the track (0..length) of the sample nearest (x, y).
  // The hint seeds a local search; if the nearest sample in the window is
  // still far away the hint went stale (wall push, separation, teleport),
  // so fall back to a full scan instead of trusting a wrong neighbourhood.
  progressAt(x, y, hint) {
    let i = this.nearestIndex(x, y, hint);
    let s = this.samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 > 60 * 60) {
      i = this.nearestIndex(x, y);
      s = this.samples[i];
    }
    return { dist: s.dist, index: i };
  }

  // Distance -> sample. Binary search on the cumulative distances: the
  // spline samples are uniform in t per segment, NOT uniform in arc length
  // (a long straight packs 7px per sample, a hairpin 1px), so a linear
  // index map would put "70px behind the line" ~200px away.
  pointAt(dist) {
    const d = ((dist % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].dist < d) lo = mid + 1;
      else hi = mid;
    }
    return this.samples[lo % this.samples.length];
  }

  // Curvature (rad per sample step, scaled) a distance ahead — the AI's
  // braking cue and the brake-zone test.
  curvatureAhead(dist, ahead) {
    const p = this.pointAt(dist + ahead);
    return p.curv;
  }

  // Signed lateral offset from the centreline: + = left of travel.
  lateral(x, y, hint) {
    const i = this.nearestIndex(x, y, hint);
    const s = this.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    return dx * -s.ty + dy * s.tx;
  }

  draw(ctx) {
    const n = this.samples.length;
    // Sand base with seeded mottling (drawn once per frame from the same
    // deterministic decor lists, so the world never flickers).
    ctx.fillStyle = TOKENS.sand;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = TOKENS.sandDark;
    for (const b of this.bushes) {
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Runoff: a wider sandy band under the asphalt.
    ctx.strokeStyle = TOKENS.dirt;
    ctx.lineWidth = TRACK.width + 26;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = this.samples[i % n];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.stroke();
    // Asphalt.
    ctx.strokeStyle = TOKENS.asphalt;
    ctx.lineWidth = TRACK.width;
    ctx.stroke();
    // Curbs: red/white dashes along both asphalt edges. Drawn as dashed
    // strokes on offset polylines (not rotated blocks): at a tight hairpin
    // the inside radius is smaller than a block, and blocks would cross
    // the road. Dashes stay on the edge at any radius.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const s = this.samples[i % n];
        const ex = s.x + -s.ty * side * (this.halfW + 3);
        const ey = s.y + s.tx * side * (this.halfW + 3);
        if (i === 0) ctx.moveTo(ex, ey);
        else ctx.lineTo(ex, ey);
      }
      ctx.closePath();
      ctx.lineWidth = 9;
      ctx.setLineDash([26, 26]);
      ctx.strokeStyle = TOKENS.curbRed;
      ctx.stroke();
      ctx.setLineDash([26, 26]);
      ctx.lineDashOffset = 26;
      ctx.strokeStyle = TOKENS.curbWhite;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    // Centre dashes.
    ctx.strokeStyle = TOKENS.line;
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = this.samples[i % n];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Brake-zone chevrons (red, pointing into the corner).
    for (const z of this.brakeZones) {
      const s = this.samples[z.at];
      ctx.fillStyle = TOKENS.curbRed;
      for (const off of [-16, 0, 16]) {
        const x = s.x + -s.ty * off;
        const y = s.y + s.tx * off;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    // Start / finish: checkered band across the asphalt.
    const s0 = this.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const sq = 9;
    for (let r = -4; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#F5F1E6';
        ctx.fillRect(c * sq - sq, r * sq, sq, sq);
      }
    }
    ctx.restore();
    // Scrub bushes, tyre stacks, trees, grandstands.
    for (const b of this.bushes) {
      ctx.fillStyle = TOKENS.scrub;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TOKENS.scrubDark;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.25, b.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of this.tyres) {
      ctx.fillStyle = '#1C1E22';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3A3E46';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of this.trees) {
      ctx.fillStyle = '#5C6E3A';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7A8B4F';
      ctx.beginPath();
      ctx.arc(t.x - 3, t.y - 4, t.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const st of this.stands) {
      ctx.fillStyle = '#8A5A2E';
      ctx.fillRect(st.x - st.w / 2, st.y - st.h / 2, st.w, st.h);
      ctx.fillStyle = '#A9713D';
      for (let r = 0; r < st.rows; r++) {
        ctx.fillRect(st.x - st.w / 2 + 4, st.y - st.h / 2 + 4 + r * 7, st.w - 8, 3);
      }
      // Crowd dots.
      ctx.fillStyle = '#F5F1E6';
      for (let i = 0; i < 26; i++) {
        const cx = st.x - st.w / 2 + 8 + ((i * 37) % (st.w - 16));
        const cy = st.y - st.h / 2 + 5 + ((i * 13) % (st.h - 10));
        ctx.fillRect(cx, cy, 2, 2);
      }
    }
  }

  // Minimap: track outline + dots, drawn into a HUD panel rectangle.
  drawMinimap(ctx, x, y, w, h, cars) {
    const n = this.samples.length;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + (this.samples[0].x / 1280) * w, y + (this.samples[0].y / 720) * h);
    for (let i = 1; i < n; i++) {
      ctx.lineTo(x + (this.samples[i].x / 1280) * w, y + (this.samples[i].y / 720) * h);
    }
    ctx.closePath();
    ctx.strokeStyle = TOKENS.hudText;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x + (car.x / 1280) * w, y + (car.y / 720) * h, car.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
