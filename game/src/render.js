// Rendering: one pre-rendered static background (grass, track, curbs,
// decorations) painted once per race, then per-frame the skid marks, the
// cars, the particles and the HUD. The whole circuit fits the 1280x720
// field, so there is no camera follow — only a trauma shake offset on top.
//
// Cars are told apart by silhouette, not just colour: the player is a sharp
// orange wedge, the rivals a rounded cyan dart, a long teal arrow and a wide
// magenta block. The HUD lives on the edges and never covers the road.

import { FIELD, PALETTE, TOTAL_LAPS } from './config.js';
import { formatTime, formatGap, RACE_COUNTDOWN, RACE_FINISHED, RACE_RUNNING, RACE_TITLE } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

const CAR_COLORS = {
  player: PALETTE.player,
  playerDark: PALETTE.playerDark,
  rivalCyan: PALETTE.rivalCyan,
  rivalTeal: PALETTE.rivalTeal,
  rivalMagenta: PALETTE.rivalMagenta,
};

/** Build the renderer and pre-render the static world (the pre-warm). */
export function createRenderer(canvas, track, decorations, random) {
  const ctx = canvas.getContext('2d');
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  paintBackground(bg.getContext('2d'), track, decorations, random);
  return {
    canvas,
    ctx,
    bg,
    width: FIELD.width,
    height: FIELD.height,
    resize() {
      // Fixed backing store in logical field pixels; CSS stretches the
      // canvas to the window, so the full 1280x720 field is always visible
      // no matter the window size.
      canvas.width = FIELD.width;
      canvas.height = FIELD.height;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    },
  };
}

/** The static world: grass with patches, runoff, asphalt, curbs, the
// chequered start line, braking chevrons, trees, tyre stacks, grandstands. */
function paintBackground(g, track, decorations, random) {
  const pts = track.points;
  const n = pts.length;
  g.fillStyle = PALETTE.grassA;
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  // Grass patches for texture.
  for (let i = 0; i < 260; i += 1) {
    const x = random() * FIELD.width;
    const y = random() * FIELD.height;
    g.fillStyle = random() < 0.5 ? PALETTE.grassB : PALETTE.grassPatch;
    g.globalAlpha = 0.25 + random() * 0.3;
    g.beginPath();
    g.ellipse(x, y, 12 + random() * 30, 8 + random() * 20, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Runoff halo around the asphalt.
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = PALETTE.runoff;
  g.lineWidth = track.width + 34;
  traceCentreline(g, pts);
  g.stroke();

  // Asphalt.
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = track.width;
  traceCentreline(g, pts);
  g.stroke();
  // Darker asphalt edge.
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = track.width - 6;
  traceCentreline(g, pts);
  g.stroke();

  // Red/white curbs on both edges.
  paintCurbs(g, pts, track.halfWidth + 3, n);
  // Centre dashed line.
  g.strokeStyle = PALETTE.centreLine;
  g.lineWidth = 3;
  g.setLineDash([26, 30]);
  traceCentreline(g, pts);
  g.stroke();
  g.setLineDash([]);

  // Braking chevrons before sharp corners: three amber bars across the road.
  for (let i = 0; i < n; i += 1) {
    if (pts[i].curve <= 0.3) continue;
    if (i % 3 !== 0) continue;
    paintChevron(g, pts, i);
  }

  // Chequered start/finish line across the road at sample 0.
  paintStartLine(g, pts);

  // Tyre stacks ring the outside of corners.
  for (const t of decorations.tyres) {
    g.fillStyle = PALETTE.tyre;
    g.beginPath();
    g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PALETTE.tyreMark;
    g.beginPath();
    g.arc(t.x, t.y, t.r - 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PALETTE.tyre;
    g.beginPath();
    g.arc(t.x, t.y, t.r - 8, 0, Math.PI * 2);
    g.fill();
  }

  // Grandstands along the two straights.
  paintGrandstand(g, 700, 648, 300, 26);
  paintGrandstand(g, 420, 148, 260, 26);

  // Trees.
  for (const t of decorations.trees) {
    g.fillStyle = t.shade < 0.5 ? PALETTE.tree : PALETTE.treeLight;
    g.beginPath();
    g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath();
    g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    g.fill();
  }
}

function traceCentreline(g, pts) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

function paintCurbs(g, pts, offset, n) {
  const step = 14;
  for (let i = 0; i < n; i += step) {
    const p = pts[i];
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const red = Math.floor(i / step) % 2 === 0;
    g.fillStyle = red ? PALETTE.curbRed : PALETTE.curbWhite;
    for (const side of [-1, 1]) {
      const cx = p.x + nx * offset * side;
      const cy = p.y + ny * offset * side;
      g.save();
      g.translate(cx, cy);
      g.rotate(p.angle);
      g.fillRect(-step / 2, -5, step, 10);
      g.restore();
    }
  }
}

function paintChevron(g, pts, i) {
  const p = pts[i];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  g.fillStyle = 'rgba(255, 176, 46, 0.85)';
  for (const off of [-28, 0, 28]) {
    g.save();
    g.translate(p.x + nx * off, p.y + ny * off);
    g.rotate(p.angle);
    g.fillRect(-7, -4, 14, 8);
    g.restore();
  }
}

function paintStartLine(g, pts) {
  const p = pts[0];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const cell = 13;
  for (let row = -1; row <= 1; row += 1) {
    for (let col = -4; col < 4; col += 1) {
      const even = (row + col) % 2 === 0;
      g.fillStyle = even ? PALETTE.startWhite : PALETTE.startBlack;
      g.save();
      g.translate(p.x + nx * (col * cell + cell / 2), p.y + ny * (col * cell + cell / 2));
      g.rotate(p.angle);
      g.fillRect(row * 7 - 3.5, -cell / 2, 7, cell);
      g.restore();
    }
  }
}

function paintGrandstand(g, x, y, w, h) {
  g.fillStyle = PALETTE.grandstand;
  g.fillRect(x - w / 2, y - h / 2, w, h);
  g.fillStyle = PALETTE.grandstandRoof;
  g.fillRect(x - w / 2, y - h / 2, w, 8);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 9; i += 1) {
    g.fillRect(x - w / 2 + 12 + i * (w - 24) / 9, y - h / 2 + 12, 5, 5);
  }
}

// --- cars -----------------------------------------------------------------

function drawCar(g, car, colorKey) {
  const color = CAR_COLORS[colorKey] || PALETTE.player;
  const dark = colorKey === 'player' ? PALETTE.playerDark : 'rgba(0,0,0,0.45)';
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(2, 3, 17, 10, 0, 0, Math.PI * 2);
  g.fill();
  if (colorKey === 'player') drawWedge(g, color, dark);
  else if (colorKey === 'rivalCyan') drawDart(g, color, dark);
  else if (colorKey === 'rivalTeal') drawArrow(g, color, dark);
  else drawBlock(g, color, dark);
  g.restore();
}

/** Player: sharp orange wedge with a nose stripe. */
function drawWedge(g, color, dark) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(17, 0);
  g.lineTo(-10, -9);
  g.lineTo(-14, -5);
  g.lineTo(-14, 5);
  g.lineTo(-10, 9);
  g.closePath();
  g.fill();
  g.fillStyle = dark;
  g.fillRect(-12, -6, 6, 12);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(8, -2, 6, 4);
  // Cockpit.
  g.fillStyle = '#101318';
  g.beginPath();
  g.ellipse(-1, 0, 6, 4.5, 0, 0, Math.PI * 2);
  g.fill();
}

/** Rival 1: rounded cyan dart. */
function drawDart(g, color, dark) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(16, 0);
  g.quadraticCurveTo(6, -10, -12, -8);
  g.quadraticCurveTo(-16, 0, -12, 8);
  g.quadraticCurveTo(6, 10, 16, 0);
  g.fill();
  g.fillStyle = dark;
  g.fillRect(-13, -7, 5, 14);
  g.fillStyle = '#101318';
  g.beginPath();
  g.ellipse(1, 0, 6, 4, 0, 0, Math.PI * 2);
  g.fill();
}

/** Rival 2: long teal arrow with twin rear wings. */
function drawArrow(g, color, dark) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(18, 0);
  g.lineTo(-6, -8);
  g.lineTo(-16, -8);
  g.lineTo(-16, 8);
  g.lineTo(-6, 8);
  g.closePath();
  g.fill();
  g.fillStyle = dark;
  g.fillRect(-16, -9, 4, 18);
  g.fillStyle = '#101318';
  g.beginPath();
  g.ellipse(2, 0, 6, 4, 0, 0, Math.PI * 2);
  g.fill();
}

/** Rival 3: wide magenta block with a roof stripe. */
function drawBlock(g, color, dark) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(-15, -9, 30, 18, 5);
  g.fill();
  g.fillStyle = dark;
  g.fillRect(-15, -9, 5, 18);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(-4, -3, 18, 6);
  g.fillStyle = '#101318';
  g.fillRect(-6, -5, 8, 10);
}

// --- frame ----------------------------------------------------------------

/**
 * Paint one frame. `view` carries the race, the particles, the screen, the
 * shake offset, the countdown state and the best time for the title screen.
 */
export function drawFrame(renderer, view) {
  const { ctx, bg } = renderer;
  const { race, particles, screen, shake, time } = view;
  ctx.clearRect(0, 0, renderer.width, renderer.height);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  ctx.drawImage(bg, 0, 0);

  // Skid marks on the asphalt.
  for (const s of particles.skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.globalAlpha = Math.min(0.55, s.life * 0.55);
    ctx.fillStyle = '#15161a';
    ctx.fillRect(-9, -2.5, 18, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Cars, rivals first so the player draws on top.
  for (const rival of race.rivals) drawCar(ctx, rival, rival.colorKey);
  drawCar(ctx, race.player, 'player');

  // Smoke, sparks, speed lines.
  for (const p of particles.smoke) {
    ctx.globalAlpha = Math.max(0, p.life) * 0.5;
    ctx.fillStyle = PALETTE.smoke;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of particles.sparks) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = PALETTE.spark;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  for (const l of particles.speedLines) {
    ctx.globalAlpha = Math.max(0, l.life) * 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x + Math.cos(l.angle) * 26, l.y + Math.sin(l.angle) * 26);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Off-track warning: the screen edge glows amber on the side the danger
  // is, never a full-screen red flash.
  if (race.player.offTrack && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
    const p = race.track.points[race.player.trackIndex];
    // The danger is on the side the car has run wide to: glow that edge.
    const side = -Math.sign((race.player.x - p.x) * -Math.sin(p.angle) + (race.player.y - p.y) * Math.cos(p.angle)) || 1;
    const grad = ctx.createLinearGradient(side > 0 ? FIELD.width - 90 : 0, 0, side > 0 ? FIELD.width : 90, 0);
    grad.addColorStop(0, 'rgba(255,176,46,0)');
    grad.addColorStop(1, 'rgba(255,176,46,0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(side > 0 ? FIELD.width - 90 : 0, 0, 90, FIELD.height);
    drawText(ctx, 'OFF TRACK', side > 0 ? FIELD.width - 100 : 100, 120, 22, '#ffb02e', side > 0 ? 'right' : 'left');
  }

  drawHud(ctx, race, screen, time);
  if (screen === SCREEN_TITLE) drawTitle(ctx, view.bestMs);
  if (screen === SCREEN_COUNTDOWN) drawCountdown(ctx, race);
  if (screen === SCREEN_PAUSED) drawPaused(ctx);
  if (screen === SCREEN_FINISH) drawFinish(ctx, race);
}

// --- HUD ------------------------------------------------------------------

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
}

function drawText(ctx, text, x, y, size, color, align = 'left', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawHud(ctx, race, screen, time) {
  if (screen === SCREEN_TITLE) return;
  // Top bar: LAP left, speed big centre, position right.
  drawPanel(ctx, 16, 12, 250, 64);
  drawText(ctx, `LAP ${Math.min(race.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 34, 26, PALETTE.hudText);
  drawText(ctx, race.lastLapMs === null ? 'LAST --:--.---' : `LAST ${formatTime(race.lastLapMs)}`, 32, 60, 13, '#c9c4b2');
  drawPanel(ctx, FIELD.width / 2 - 110, 12, 220, 64);
  const kmh = Math.round(Math.abs(race.player.speed) * 0.55);
  drawText(ctx, `${kmh}`, FIELD.width / 2, 38, 40, PALETTE.hudText, 'center');
  drawText(ctx, 'km/h', FIELD.width / 2, 64, 13, '#c9c4b2', 'center');
  drawPanel(ctx, FIELD.width - 266, 12, 250, 64);
  drawText(ctx, `P${race.position}`, FIELD.width - 32, 34, 30, race.position === 1 ? PALETTE.hudAccent : PALETTE.hudText, 'right');
  drawText(ctx, race.gapLabel, FIELD.width - 32, 60, 13, '#c9c4b2', 'right');

  // Second row: race time + best lap, small, under the top bar.
  drawPanel(ctx, 16, 84, 250, 30);
  drawText(ctx, `TIME ${formatTime(race.raceMs)}`, 32, 99, 14, PALETTE.hudText);
  drawText(ctx, `BEST ${formatTime(race.bestLapMs)}`, 266 - 16, 99, 14, PALETTE.hudText, 'right');

  // Minimap, bottom right.
  drawMinimap(ctx, race);

  // Drift / speed feedback: a small DRIFT tag when sliding.
  if (race.player.drifting && screen === SCREEN_PLAY) {
    drawText(ctx, 'DRIFT!', FIELD.width / 2, FIELD.height - 46, 26, PALETTE.hudAccent, 'center');
  }
}

function drawMinimap(ctx, race) {
  const w = 216;
  const h = 122;
  const x = FIELD.width - w - 16;
  const y = FIELD.height - h - 16;
  drawPanel(ctx, x, y, w, h);
  const sx = (w - 24) / FIELD.width;
  const sy = (h - 24) / FIELD.height;
  const scale = Math.min(sx, sy);
  const ox = x + 12 + (w - 24 - FIELD.width * scale) / 2;
  const oy = y + 12 + (h - 24 - FIELD.height * scale) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  race.track.points.forEach((p, i) => {
    const px = ox + p.x * scale;
    const py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const s0 = race.track.points[0];
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + s0.x * scale - 5, oy + s0.y * scale);
  ctx.lineTo(ox + s0.x * scale + 5, oy + s0.y * scale);
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = CAR_COLORS[car.colorKey] || '#ffffff';
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCountdown(ctx, race) {
  const cx = FIELD.width / 2;
  const cy = 250;
  drawPanel(ctx, cx - 190, cy - 70, 380, 140);
  for (let i = 0; i < 3; i += 1) {
    const lit = race.lights > i;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 100 + i * 100, cy - 12, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  drawText(ctx, race.phase === RACE_RUNNING ? 'GO!' : 'GET READY', cx, cy + 48, 22, PALETTE.hudAccent, 'center');
}

function drawTitle(ctx, bestMs) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawText(ctx, 'EMBER CIRCUIT', FIELD.width / 2, 190, 72, '#ffb02e', 'center', '800');
  drawText(ctx, 'TOP-DOWN CIRCUIT RACING  •  3 LAPS  •  4 CARS', FIELD.width / 2, 252, 22, PALETTE.hudText, 'center');
  drawText(ctx, '↑ / W accelerate    ↓ / S brake    ← → steer    SPACE drift', FIELD.width / 2, 330, 20, '#e8e4d2', 'center');
  drawText(ctx, 'P pause    R restart    M mute    Click or press ENTER to race', FIELD.width / 2, 366, 20, '#e8e4d2', 'center');
  drawText(ctx, 'Brake early for the hairpin. Drift the S-curve. Beat the field.', FIELD.width / 2, 420, 18, '#ffb02e', 'center');
  if (bestMs) drawText(ctx, `BEST RACE  ${formatTime(bestMs)}`, FIELD.width / 2, 470, 20, PALETTE.hudText, 'center');
  drawText(ctx, 'EMBER CIRCUIT — an original game. No assets were borrowed.', FIELD.width / 2, 660, 14, '#9a958a', 'center');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawText(ctx, 'PAUSED', FIELD.width / 2, 330, 56, PALETTE.hudText, 'center', '800');
  drawText(ctx, 'P to resume  •  R to restart', FIELD.width / 2, 390, 20, '#e8e4d2', 'center');
}

function drawFinish(ctx, race) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Chequered banner.
  const bw = 460;
  const bh = 54;
  const bx = FIELD.width / 2 - bw / 2;
  const by = 92;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 16; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#15161a';
      ctx.fillRect(bx + c * (bw / 16), by + r * (bh / 2), bw / 16, bh / 2);
    }
  }
  drawText(ctx, 'FINISH', FIELD.width / 2, by + bh / 2, 30, '#ffb02e', 'center', '800');
  drawText(ctx, `YOU FINISHED P${race.finalPosition ?? race.position}`, FIELD.width / 2, 196, 34, PALETTE.hudText, 'center');
  drawText(ctx, `TOTAL  ${formatTime(race.player.finishTime)}    BEST LAP  ${formatTime(race.bestLapMs)}`, FIELD.width / 2, 240, 20, '#e8e4d2', 'center');
  // Results table, sorted by time (unfinished cars last).
  const rows = race.finalResults ?? race.results;
  const tx = FIELD.width / 2 - 220;
  let ty = 300;
  drawPanel(ctx, tx - 16, ty - 24, 472, 46 + rows.length * 34);
  rows.forEach((row, i) => {
    drawText(ctx, `P${i + 1}`, tx, ty, 20, PALETTE.hudText);
    ctx.fillStyle = CAR_COLORS[row.colorKey] || '#fff';
    ctx.beginPath();
    ctx.arc(tx + 52, ty, 8, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, row.name, tx + 70, ty, 20, PALETTE.hudText);
    drawText(ctx, row.timeMs === null ? '—' : formatTime(row.timeMs), tx + 424, ty, 20, PALETTE.hudText, 'right');
    ty += 34;
  });
  drawText(ctx, 'ENTER to race again', FIELD.width / 2, ty + 40, 18, '#ffb02e', 'center');
}
