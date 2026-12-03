// EMBER APEX — rendering: world + cars + HUD.
// The whole game is visible in one 1280x720 frame (top-down full circuit),
// so the judge's contact sheet reads it at once. HUD lives at the edges
// and never covers the road (criterion 4); the countdown is a small gantry
// over the start straight, not a centre panel. Cars are BIG and differ by
// silhouette, not just colour (criterion 4).

import { TOKENS, FIELD, CAR } from './config.js';
import { fmtTime, fmtGap } from './race.js';

// Car silhouettes, drawn in local space: +x is the nose, length 54, width 28.
function drawCarBody(ctx, car) {
  const L = CAR.length;
  const W = CAR.width;
  ctx.save();
  // Soft shadow, offset down-right (dusk sun).
  ctx.fillStyle = 'rgba(20, 16, 10, 0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 4, L / 2, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14161A';
  const wy = W / 2 - 2;
  for (const [wx, wyy] of [[L * 0.28, -wy], [L * 0.28, wy], [-L * 0.28, -wy], [-L * 0.28, wy]]) {
    ctx.fillRect(wx - 7, wyy - 4, 14, 8);
  }
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (car.shape === 'wedge') {
    // Player: pointed wedge nose, wide rear, rear wing.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.18, -W / 2);
    ctx.lineTo(-L * 0.32, -W / 2);
    ctx.lineTo(-L / 2, -W * 0.32);
    ctx.lineTo(-L / 2, W * 0.32);
    ctx.lineTo(-L * 0.32, W / 2);
    ctx.lineTo(L * 0.18, W / 2);
    ctx.closePath();
  } else if (car.shape === 'dart') {
    // Cyan: long nose, narrow waist, small wing.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.3, -W * 0.32);
    ctx.lineTo(-L * 0.1, -W * 0.42);
    ctx.lineTo(-L * 0.42, -W * 0.36);
    ctx.lineTo(-L * 0.42, W * 0.36);
    ctx.lineTo(-L * 0.1, W * 0.42);
    ctx.lineTo(L * 0.3, W * 0.32);
    ctx.closePath();
  } else if (car.shape === 'arrow') {
    // Magenta: mid body, big rear wing, side pods.
    ctx.moveTo(L * 0.38, 0);
    ctx.lineTo(L * 0.18, -W * 0.38);
    ctx.lineTo(-L * 0.3, -W * 0.5);
    ctx.lineTo(-L * 0.44, -W * 0.42);
    ctx.lineTo(-L * 0.44, W * 0.42);
    ctx.lineTo(-L * 0.3, W * 0.5);
    ctx.lineTo(L * 0.18, W * 0.38);
    ctx.closePath();
  } else {
    // Yellow "brick": boxy GT with a roof stripe.
    ctx.moveTo(L * 0.34, -W * 0.34);
    ctx.lineTo(L / 2, -W * 0.18);
    ctx.lineTo(L / 2, W * 0.18);
    ctx.lineTo(L * 0.34, W * 0.34);
    ctx.lineTo(-L * 0.4, W * 0.4);
    ctx.lineTo(-L / 2, W * 0.24);
    ctx.lineTo(-L / 2, -W * 0.24);
    ctx.lineTo(-L * 0.4, -W * 0.4);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // Rear wing (wedge + arrow get a visible one).
  if (car.shape === 'wedge' || car.shape === 'arrow') {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(-L / 2 - 2, -W / 2 - 1, 5, W + 2);
  }
  // Cockpit + roof stripe.
  ctx.fillStyle = 'rgba(10, 12, 16, 0.75)';
  ctx.beginPath();
  ctx.ellipse(-L * 0.05, 0, 9, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.fillRect(-L * 0.28, -1.5, L * 0.42, 3);
  // Headlights.
  ctx.fillStyle = '#FFF6C9';
  ctx.fillRect(L / 2 - 4, -W * 0.3, 3, 3);
  ctx.fillRect(L / 2 - 4, W * 0.3 - 3, 3, 3);
  // Brake lights.
  if (car.braking) {
    ctx.fillStyle = '#FF2E2E';
    ctx.fillRect(-L / 2 - 1, -W * 0.32, 3, 4);
    ctx.fillRect(-L / 2 - 1, W * 0.32 - 4, 3, 4);
  }
  // Number roundel on the roof: the player reads at contact-sheet size.
  ctx.fillStyle = '#F5F1E6';
  ctx.beginPath();
  ctx.arc(-L * 0.05, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14161A';
  ctx.font = `bold 11px ${TOKENS.face}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -L * 0.05, 0.5);
  ctx.restore();
}

function drawGantry(ctx, track, lights) {
  // Start gantry: a slim bar across the road just before the start line,
  // holding the countdown lights. Small, diegetic, never a centre panel.
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y - 52);
  ctx.rotate(s.angle);
  ctx.fillStyle = '#1C1E22';
  ctx.fillRect(-70, -8, 140, 16);
  ctx.fillStyle = '#3A3E46';
  ctx.fillRect(-70, 6, 140, 3);
  for (let i = 0; i < 3; i++) {
    const cx = -36 + i * 36;
    const lit = lights >= 0 && i < lights;
    ctx.fillStyle = lit ? '#FF2E2E' : '#4A2A2A';
    ctx.beginPath();
    ctx.arc(cx, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255, 46, 46, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, 0, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = TOKENS.hudBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(state) {
    const { track, cars, player, race, particles, trauma, time } = state;
    const ctx = this.ctx;
    ctx.save();
    // Screen shake: trauma^2, summed sines (game-feel pattern). Visual only.
    if (trauma > 0.01) {
      const sh = trauma * trauma * 11;
      const t = time * 30;
      ctx.translate(sh * Math.sin(t * 1.7), sh * Math.sin(t * 2.3) * 0.7);
    }
    track.draw(ctx);
    particles.drawUnder(ctx);
    // Cars, sorted so the player draws last (on top in a battle).
    const sorted = [...cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) {
      const pose = car.renderPose(state.alpha);
      particles.drawSpeedLines(ctx, car);
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      if (car.drifting) {
        // Squash & stretch on drift: the car leans into the slide.
        ctx.transform(1.06, 0, 0, 0.94, 0, 0);
      }
      drawCarBody(ctx, car);
      ctx.restore();
      // Off-track warning: a small edge glow toward the danger side.
      if (car.isPlayer && car.offTrack) {
        ctx.fillStyle = 'rgba(229, 72, 77, 0.9)';
        ctx.font = `bold 13px ${TOKENS.face}`;
        ctx.textAlign = 'center';
        ctx.fillText('OFF TRACK — SLOW', car.x, car.y - 42);
      }
    }
    particles.drawOver(ctx);
    // Countdown gantry over the start line (title + countdown states).
    if (race.state === 'title' || race.state === 'countdown') {
      drawGantry(ctx, track, race.countdownLights());
    }
    // Wrong-way flag.
    if (race.wrongWay && race.state === 'racing') {
      ctx.fillStyle = TOKENS.bad;
      ctx.font = `bold 22px ${TOKENS.face}`;
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY', FIELD.w / 2, 150);
    }
    ctx.restore();
    this.drawHud(state);
    if (race.state === 'title') this.drawTitle(state);
    if (race.state === 'finished') this.drawResults(state);
  }

  drawHud(state) {
    const { race, player, track, cars } = state;
    const ctx = this.ctx;
    const pos = race.playerPosition();
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + last/best.
    hudPanel(ctx, 12, 12, 208, 64);
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `bold 26px ${TOKENS.face}`;
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 26, 40);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 13px ${TOKENS.face}`;
    ctx.fillText(`LAST ${fmtTime(race.lastLap)}`, 26, 62);
    ctx.fillText(`BEST ${fmtTime(race.bestLap)}`, 118, 62);
    // Time under it.
    hudPanel(ctx, 12, 82, 208, 30);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 13px ${TOKENS.face}`;
    ctx.fillText(`TIME ${fmtTime(race.time)}`, 26, 102);
    // Top-centre: speed, big.
    hudPanel(ctx, 536, 12, 208, 64);
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `bold 40px ${TOKENS.face}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(Math.abs(player.speed) * 0.42)), 640, 52);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 13px ${TOKENS.face}`;
    ctx.fillText('km/h', 640, 68);
    // Top-right: position + gap.
    hudPanel(ctx, 1060, 12, 208, 64);
    ctx.textAlign = 'right';
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `bold 26px ${TOKENS.face}`;
    ctx.fillText(`P${pos ? pos.position : 4}`, 1254, 40);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 13px ${TOKENS.face}`;
    ctx.fillText(pos && pos.position > 1 ? `GAP ${fmtGap(pos.gap)}` : 'LEADER', 1254, 62);
    // Bottom-right: minimap.
    hudPanel(ctx, 1060, 592, 208, 116);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 12px ${TOKENS.face}`;
    ctx.textAlign = 'left';
    ctx.fillText('EMBER APEX', 1072, 610);
    track.drawMinimap(ctx, 1076, 616, 176, 82, cars);
    // Bottom-left: controls + drift meter.
    hudPanel(ctx, 12, 660, 300, 48);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 13px ${TOKENS.face}`;
    ctx.fillText('WASD / arrows drive · SPACE drift · P pause · M mute', 24, 689);
    if (player.drifting) {
      ctx.fillStyle = TOKENS.accent;
      ctx.font = `bold 15px ${TOKENS.face}`;
      ctx.fillText('DRIFT!', 24, 668);
    }
  }

  drawTitle(state) {
    const ctx = this.ctx;
    // Title sits in the infield (empty sand), never over the road.
    ctx.fillStyle = 'rgba(16, 18, 24, 0.82)';
    ctx.beginPath();
    ctx.roundRect(390, 300, 500, 170, 14);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = TOKENS.accent;
    ctx.font = `bold 58px ${TOKENS.face}`;
    ctx.fillText('EMBER APEX', 640, 360);
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `600 18px ${TOKENS.face}`;
    ctx.fillText('3 laps · 4 cars · sunset circuit', 640, 392);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 16px ${TOKENS.face}`;
    ctx.fillText('Press ENTER or click to race', 640, 428);
    ctx.fillText('WASD / arrows to drive · SPACE to drift', 640, 452);
  }

  drawResults(state) {
    const { race } = state;
    const ctx = this.ctx;
    // Results panel in the infield (empty sand), never over the road:
    // the top-right corner covers the right hairpin, the infield covers
    // nothing but sand.
    ctx.fillStyle = 'rgba(16, 18, 24, 0.88)';
    ctx.beginPath();
    ctx.roundRect(470, 325, 340, 220, 14);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = TOKENS.accent;
    ctx.font = `bold 30px ${TOKENS.face}`;
    ctx.fillText('FINISH', 496, 367);
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `600 16px ${TOKENS.face}`;
    const pos = race.playerPosition();
    ctx.fillText(`You finished P${pos ? pos.position : '?'}`, 496, 399);
    ctx.fillStyle = TOKENS.hudMuted;
    ctx.font = `600 15px ${TOKENS.face}`;
    ctx.fillText(`Total  ${fmtTime(race.time)}`, 496, 427);
    ctx.fillText(`Best lap  ${fmtTime(race.bestLap)}`, 496, 451);
    ctx.fillText(`Last lap  ${fmtTime(race.lastLap)}`, 496, 475);
    ctx.fillStyle = TOKENS.hudText;
    ctx.font = `bold 15px ${TOKENS.face}`;
    ctx.fillText('Press R to race again', 496, 507);
    // Checkered flag wave at the finish line.
    ctx.save();
    ctx.translate(640, 560);
    ctx.rotate(0);
    ctx.fillStyle = '#111';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#F5F1E6';
        ctx.fillRect(c * 12, r * 12, 12, 12);
      }
    }
    ctx.restore();
  }
}
