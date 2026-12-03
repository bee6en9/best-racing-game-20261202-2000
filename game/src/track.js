// EMBER CIRCUIT — the circuit itself: a closed Catmull-Rom loop through a
// hand-placed set of control points (hairpin + S-curve + long straight), sampled
// into a dense centreline the cars, the renderer and the minimap all share.
//
// The centreline is the source of truth for everything positional: how far a
// car has travelled, whether it is on the asphalt, and where the racing line
// bends next. Cars never need a wall mesh — distance to the centreline is the
// wall.

import { FIELD } from './config.js';

// Control points in driving order, on the 1280x720 field. The shape is the
// memorable bit: bottom straight, a fast right-hander, a long top straight,
// an S-curve that dips and rises, then a tight left hairpin back onto the
// start straight.
const CONTROL = [
  [640, 598],
  [950, 598],
  [1108, 556],
  [1146, 430],
  [1086, 300],
  [924, 232],
  [756, 202],
  [598, 232],
  [470, 302],
  [332, 262],
  [212, 322],
  [162, 442],
  [222, 542],
  [382, 590],
];

export const TRACK_WIDTH = 104;
export const HALF_WIDTH = TRACK_WIDTH / 2;
export const SAMPLES = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline once; every point carries its tangent and distance. */
export function buildTrack() {
  const n = CONTROL.length;
  const points = [];
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    const per = SAMPLES / n;
    for (let s = 0; s < per; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / per);
      points.push({ x, y, angle: 0, dist: 0 });
    }
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = length;
    length += seg;
  }
  // Curvature per sample: angle change over the next few samples, used for
  // braking-zone paint and for the AI's corner speed.
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 6) % points.length];
    let turn = b.angle - a.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    a.curve = Math.abs(turn);
  }
  return { points, length, width: TRACK_WIDTH, halfWidth: HALF_WIDTH, startIndex: 0 };
}

/** Centreline point at a (possibly fractional, wrapping) sample index. */
export function pointAt(track, index) {
  const n = track.points.length;
  const i = ((Math.floor(index) % n) + n) % n;
  return track.points[i];
}

/** Sample index nearest to (x, y), searching around a hint first so a car
// that moves a little each step never pays for a full-track scan. */
export function nearestIndex(track, x, y, hint) {
  const pts = track.points;
  const n = pts.length;
  let best = hint;
  let bestD = Infinity;
  const coarse = 24;
  for (let i = 0; i < n; i += coarse) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // Refine around the coarse winner and around the hint, whichever is closer.
  const seeds = [best, hint];
  for (const seed of seeds) {
    for (let off = -coarse; off <= coarse; off += 1) {
      const i = ((seed + off) % n + n) % n;
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at a sample: + means left of
// the driving direction, - means right. */
export function lateralOffset(track, index, x, y) {
  const p = pointAt(track, index);
  const dx = x - p.x;
  const dy = y - p.y;
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return dx * nx + dy * ny;
}

/** Grid slot for a car at the start line: two rows, staggered, behind the
// chequered line, facing along the straight. */
export function gridSlot(track, slot) {
  const start = pointAt(track, 0);
  const ahead = 26 + Math.floor(slot / 2) * 44;
  const side = slot % 2 === 0 ? -24 : 24;
  const back = start.angle + Math.PI;
  const x = start.x + Math.cos(back) * ahead + Math.cos(start.angle + Math.PI / 2) * side;
  const y = start.y + Math.sin(back) * ahead + Math.sin(start.angle + Math.PI / 2) * side;
  return { x, y, angle: start.angle };
}

/** Where the braking zone starts before a sharp corner: the first sample
// ahead of `index` whose curvature crosses the threshold. */
export function cornerAhead(track, index, lookahead) {
  const pts = track.points;
  for (let i = 4; i < lookahead; i += 1) {
    const p = pts[(index + i) % pts.length];
    if (p.curve > 0.16) return { distance: i, curve: p.curve };
  }
  return null;
}

/**
 * Fastest speed that can hold the sharpest corner in the next `lookahead`
 * samples, plus how far away that corner is. A corner of radius R (from the
 * curvature over a 6-sample arc) needs v <= steerRate * R, with a little
 * margin. Returns { limit: Infinity, distancePx: Infinity } when the road
 * ahead is straight enough for full speed.
 */
export function cornerSpeedLimit(track, index, lookahead, steerRate) {
  const pts = track.points;
  const segLen = track.length / pts.length;
  const arc = segLen * 6;
  let limit = Infinity;
  let distancePx = Infinity;
  for (let i = 4; i < lookahead; i += 1) {
    const p = pts[(index + i) % pts.length];
    if (p.curve <= 0.05) continue;
    const radius = arc / p.curve;
    const v = steerRate * radius * 0.92;
    if (v < limit) {
      limit = v;
      distancePx = i * segLen;
    }
  }
  return { limit, distancePx };
}

/** Braking distance in px to drop from `from` to `to` at `brake` px/s^2,
 * plus a small margin so the car is settled before the corner. */
export function brakingDistance(from, to, brake) {
  if (from <= to) return 0;
  return (from * from - to * to) / (2 * brake) + 50;
}

/** Decorations, placed once from the seeded RNG: trees, tyre stacks and two
// grandstands along the straights. Positions are kept off the asphalt by
// testing distance to the centreline. */
export function buildDecorations(track, random) {
  const trees = [];
  const tyres = [];
  let guard = 0;
  while (trees.length < 46 && guard < 600) {
    guard += 1;
    const x = 30 + random() * (FIELD.width - 60);
    const y = 30 + random() * (FIELD.height - 60);
    const near = nearestIndex(track, x, y, 0);
    if (near.dist < HALF_WIDTH + 46) continue;
    trees.push({ x, y, r: 9 + random() * 9, shade: random() });
  }
  guard = 0;
  while (tyres.length < 14 && guard < 400) {
    guard += 1;
    const x = 40 + random() * (FIELD.width - 80);
    const y = 40 + random() * (FIELD.height - 80);
    const near = nearestIndex(track, x, y, 0);
    if (near.dist < HALF_WIDTH + 26 || near.dist > HALF_WIDTH + 90) continue;
    tyres.push({ x, y, r: 11 + random() * 4 });
  }
  return { trees, tyres };
}
