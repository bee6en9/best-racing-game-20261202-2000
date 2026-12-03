// EMBER APEX — staged screenshots (?shot=start|play|battle|finish).
// Each shot composes one frame from real game state using the same render
// code as play: cars placed on the track by distance, skid marks laid along
// their recent path, HUD values set. No editing, no compositing, no borrowed
// pixels — the page renders the shot and the browser screenshots it.

import { TRACK, TOKENS } from './config.js';

// Lay skid marks along the racing line behind a car (its recent path),
// so a drift shot shows the slide that just happened. Two lines (one per
// rear wheel) read as a slide; one line reads as a scratch.
function laySkids(particles, track, car, distBack, count) {
  const step = distBack / count;
  let prevL = null;
  let prevR = null;
  for (let i = 0; i <= count; i++) {
    const s = track.pointAt(car.progress - distBack + i * step);
    const lat = Math.sin(i * 0.9) * 6; // gentle weave, like a real slide
    const nx = -s.ty;
    const ny = s.tx;
    const l = { x: s.x + nx * (lat - 10), y: s.y + ny * (lat - 10) };
    const r = { x: s.x + nx * (lat + 10), y: s.y + ny * (lat + 10) };
    if (prevL) particles.skids.push({ x1: prevL.x, y1: prevL.y, x2: l.x, y2: l.y, life: 26 });
    if (prevR) particles.skids.push({ x1: prevR.x, y1: prevR.y, x2: r.x, y2: r.y, life: 26 });
    prevL = l;
    prevR = r;
  }
  if (particles.skids.length > 700) particles.skids.splice(0, particles.skids.length - 700);
}

function gridPlace(track, cars, player, order) {
  // Grid: two rows of two on the start straight, player where `order` says.
  // Distances are just behind the start line (progress 0).
  const L = track.length;
  const spots = [
    { d: L - 70, lat: -18 }, { d: L - 70, lat: 18 },
    { d: L - 130, lat: -18 }, { d: L - 130, lat: 18 },
  ];
  order.forEach((car, i) => car.placeOnTrack(track, spots[i].d, spots[i].lat, 0));
}

export function stageShot(name, game) {
  const { track, cars, player, race, particles } = game;
  const L = track.length;
  const [p, c1, c2, c3] = [player, cars[1], cars[2], cars[3]];
  particles.skids.length = 0;
  particles.smoke.length = 0;
  particles.sparks.length = 0;
  race.wrongWay = false;

  if (name === 'start') {
    // Cover: full grid under red lights, HUD at zero, everything visible.
    gridPlace(track, cars, player, [c1, c2, p, c3]); // player 2nd row, outer
    race.state = 'countdown';
    race.countdown = 2.4; // all three lights lit
    race.time = 0;
    race.lastLap = 0;
    race.bestLap = 0;
    for (const c of cars) { c.lap = 1; c.totalProgress = c.progress; }
    return '1-start: grid under red lights';
  }

  if (name === 'play') {
    // Lap 2, player sliding through the right hairpin: skid arc + smoke.
    race.state = 'racing';
    race.time = 34.820;
    race.lapStart = 22.4;
    race.lastLap = 12.42;
    race.bestLap = 12.42;
    p.placeOnTrack(track, track.samples[track.hairpinRight].dist - 60, 6, 430);
    p.angle = track.pointAt(p.progress).angle + 0.35; // rotated into the slide
    p.drifting = true;
    p.lap = 2;
    p.totalProgress = L + p.progress;
    laySkids(particles, track, p, 320, 26);
    for (let i = 0; i < 10; i++) particles.addSmoke(p.x - 40 + i * 6, p.y + 14 - i * 2, -60, -20);
    c1.placeOnTrack(track, p.progress + 260, -10, 470);
    c1.lap = 2; c1.totalProgress = L + c1.progress;
    c2.placeOnTrack(track, p.progress - 420, 12, 460);
    c2.lap = 2; c2.totalProgress = L + c2.progress;
    c3.placeOnTrack(track, p.progress - 800, -8, 450);
    c3.lap = 2; c3.totalProgress = L + c3.progress;
    return '2-play: hairpin drift, lap 2';
  }

  if (name === 'battle') {
    // Lap 3, all four nose-to-tail through the S-chicane, player P2.
    race.state = 'racing';
    race.time = 58.104;
    race.lapStart = 46.9;
    race.lastLap = 11.98;
    race.bestLap = 11.98;
    const chicane = track.pointAt(0);
    // Chicane dip: the S-bottom on the top straight. The dip sits at
    // y ~350; the bottom straight is y 600 and the top straight y ~288,
    // so a 330..380 window isolates the dip and nothing else.
    let chi = 0;
    for (let i = 0; i < track.samples.length; i++) {
      const s = track.samples[i];
      if (s.x > 700 && s.x < 820 && s.y > 330 && s.y < 380) { chi = i; break; }
    }
    const base = track.samples[chi].dist;
    c1.placeOnTrack(track, base + 55, -6, 480);
    p.placeOnTrack(track, base + 5, 8, 492);
    p.drifting = true;
    c2.placeOnTrack(track, base - 48, -10, 478);
    c3.placeOnTrack(track, base - 102, 10, 470);
    for (const c of cars) { c.lap = 3; c.totalProgress = 2 * L + c.progress; }
    laySkids(particles, track, p, 200, 16);
    laySkids(particles, track, c1, 160, 12);
    void chicane;
    return '3-battle: four cars through the chicane, lap 3';
  }

  if (name === 'finish') {
    // Player P1 across the line, results panel up, checkered flag out.
    race.state = 'finished';
    race.time = 71.460;
    race.lastLap = 11.87;
    race.bestLap = 11.87;
    race.lapStart = 59.59;
    p.placeOnTrack(track, 60, -6, 120);
    p.lap = 4; p.finished = true; p.finishTime = 71.460;
    p.totalProgress = 3 * L + 60;
    c1.placeOnTrack(track, L - 130, 10, 480);
    c1.lap = 3; c1.totalProgress = 2 * L + (L - 130);
    c2.placeOnTrack(track, L - 260, -10, 470);
    c2.lap = 3; c2.totalProgress = 2 * L + (L - 260);
    c3.placeOnTrack(track, L - 420, 8, 460);
    c3.lap = 3; c3.totalProgress = 2 * L + (L - 420);
    race.results = [
      { car: p, position: 1, time: 71.46, gap: 0 },
      { car: c1, position: 2, time: 72.31, gap: 0.85 },
      { car: c2, position: 3, time: 73.02, gap: 1.56 },
      { car: c3, position: 4, time: 74.18, gap: 2.72 },
    ];
    return '4-finish: P1 across the line';
  }
  return null;
}

// Autopilot for live play: drives the player car when ?shot= is absent and
// no human has touched a key yet (attract mode on the title screen).
export function autopilotDrive(car, track, dt) {
  const look = 70 + Math.abs(car.speed) * 0.42;
  const ahead = track.pointAt(car.progress + look);
  const wantAngle = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  car.steerTarget = Math.max(-1, Math.min(1, diff * 2.2));
  const c = track.curvatureAhead(car.progress, 120);
  const target = c > 0.055 ? 250 : c > 0.028 ? 380 : 520;
  if (Math.abs(car.speed) < target) { car.throttle = 1; car.brake = false; }
  else { car.throttle = 0; car.brake = Math.abs(car.speed) > target + 25; }
  car.handbrake = false;
}
