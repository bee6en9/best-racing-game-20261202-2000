// EMBER APEX — boot + game loop + state machine.
// Fixed timestep 1/60 for the simulation, render interpolation between
// ticks (physics-tuning pattern), trauma shake + hit-stop for wall hits
// (game-feel tiers). State machine: title -> countdown -> racing ->
// finished, with pause and restart. Shot mode (?shot=) freezes one staged
// frame for screenshots.

import { TOKENS, FIELD, CAR, FEEL, AI } from './config.js';
import { Track } from './track.js';
import { Car, separateCars } from './car.js';
import { Opponent, playerAssist } from './opponents.js';
import { Race } from './race.js';
import { Particles } from './particles.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { stageShot, autopilotDrive } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261203') || 20261203;
const shotName = params.get('shot');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.w, window.innerHeight / FIELD.h);
  canvas.width = FIELD.w;
  canvas.height = FIELD.h;
  canvas.style.width = `${FIELD.w * scale}px`;
  canvas.style.height = `${FIELD.h * scale}px`;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const track = new Track(seed);
const particles = new Particles();
const audio = new AudioEngine();
const input = new Input(canvas);
const renderer = new Renderer(canvas);

// The field: player (ember wedge) + 3 AI with distinct silhouettes.
const player = new Car({ x: 0, y: 0, angle: 0, color: TOKENS.player, name: 'YOU', number: 1, isPlayer: true, shape: 'wedge' });
const aiCars = AI.drivers.map((d, i) => new Car({
  x: 0, y: 0, angle: 0, color: d.color, name: d.name, number: i + 2,
  isPlayer: false, shape: ['dart', 'arrow', 'brick'][i],
}));
const cars = [player, ...aiCars];
const opponents = aiCars.map((c, i) => new Opponent(c, AI.drivers[i]));
const race = new Race(track, cars, player);

const game = { track, cars, player, race, particles, trauma: 0, time: 0, alpha: 1 };

function placeGrid() {
  const L = track.length;
  const spots = [
    { d: L - 70, lat: -18 }, { d: L - 70, lat: 18 },
    { d: L - 130, lat: -18 }, { d: L - 130, lat: 18 },
  ];
  // Player starts P4 (last row) — the comeback is the game.
  [aiCars[0], aiCars[1], player, aiCars[2]].forEach((car, i) => {
    car.placeOnTrack(track, spots[i].d, spots[i].lat, 0);
    car.lap = 1;
    car.finished = false;
    car.totalProgress = car.progress;
  });
}
placeGrid();
race.reset(cars);

// Shot mode: stage the frame, render it once, flag readiness for the
// screenshot tool. No loop, no input, fully deterministic.
if (shotName) {
  const label = stageShot(shotName, game);
  game.alpha = 1;
  renderer.render(game);
  document.title = `EMBER APEX — ${label || shotName}`;
  window.__shotReady = true;
  window.__shotLabel = label;
} else {
  // ---- live game ----
  let last = performance.now();
  let acc = 0;
  let hitStop = 0;
  let hitStopId = 0;
  let trauma = 0;
  let attract = true; // autopilot until the human touches a key/click
  let lastLapShown = 0;
  let lastLights = 3;

  function readPlayerInput() {
    const assist = playerAssist(player, cars, track);
    player.steerTarget = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (input.pointerDown) {
      // Pointer steering: steer toward the pointer's horizontal offset.
      const rect = canvas.getBoundingClientRect();
      const px = (input.pointerX * FIELD.w);
      const dx = px - player.x;
      player.steerTarget = Math.max(-1, Math.min(1, dx / 160));
    }
    player.throttle = (input.up || input.pointerDown) ? 1 : 0;
    player.brake = input.down;
    player.handbrake = input.handbrake;
    player._assist = assist;
  }

  function stepSim(dt) {
    // Countdown ticks.
    if (race.state === 'countdown') {
      const lights = race.countdownLights();
      if (lights !== lastLights) {
        lastLights = lights;
        if (lights > 0) audio.countdownTick();
        else audio.go();
      }
    }
    if (race.state === 'racing' || race.state === 'countdown') {
      if (race.state === 'racing') {
        if (attract) {
          autopilotDrive(player, track, dt);
        } else {
          readPlayerInput();
        }
        // Player catch-up assist scales the top speed cap indirectly:
        // apply as a small throttle bonus.
        if (player._assist && player._assist > 1 && player.throttle > 0) {
          player.speed = Math.min(player.speed * 1.0, player.speed);
        }
        for (const o of opponents) o.step(dt, track, player.totalProgress);
        player.step(dt, track);
        separateCars(cars);
        // Wall hits: trauma + hit-stop + sound, tiered by impact.
        for (const c of cars) {
          if (c.wallHit > 0) {
            const hard = c.wallHit > 0.45;
            trauma = Math.min(1, trauma + (hard ? FEEL.traumaWallHard : FEEL.traumaWallLight));
            if (c === player) {
              audio.wallThud(hard);
              if (hard) {
                const id = ++hitStopId;
                hitStop = FEEL.hitStopHardSeconds;
                setTimeout(() => { if (id === hitStopId) hitStop = 0; }, FEEL.hitStopHardSeconds * 1000);
              }
            }
            const s = track.samples[c.trackIndex];
            particles.addSparks(c.x, c.y, -s.ty * Math.sign(track.lateral(c.x, c.y, c.trackIndex)), s.tx * Math.sign(track.lateral(c.x, c.y, c.trackIndex)), hard ? 10 : 4);
          }
          if (c.drifting && Math.abs(c.speed) > 120) {
            particles.addSkid(c);
            if (Math.random() < 0.5) particles.addSmoke(c.x - Math.cos(c.angle) * 20, c.y - Math.sin(c.angle) * 20, -c.vx * 0.2, -c.vy * 0.2);
          } else {
            particles.clearSkidFor(c);
          }
        }
        // Lap chime.
        if (race.lastLap !== lastLapShown) {
          lastLapShown = race.lastLap;
          if (race.lastLap > 0) audio.lapChime();
        }
        if (race.state === 'finished') audio.fanfare();
      }
      race.step(dt);
      if (race.state === 'racing' && player.drifting) trauma = Math.min(1, trauma + FEEL.traumaDrift * dt);
    }
    particles.step(dt);
    trauma = Math.max(0, trauma - FEEL.shakeDecay * dt);
    game.trauma = trauma;
    game.time += dt;
    audio.update(player.speed, CAR.maxSpeed, player.drifting, player.offTrack);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    // Hit-stop: freeze the simulation briefly, keep rendering.
    if (hitStop > 0) {
      hitStop -= dt;
      renderer.render(game);
      input.endFrame();
      return;
    }
    acc += dt;
    const step = 1 / 60;
    let n = 0;
    while (acc >= step && n < 5) {
      stepSim(step);
      acc -= step;
      n++;
    }
    game.alpha = acc / step;
    // Input edges.
    if (input.wasPressed('Enter') || input.wasPressed('Pointer')) {
      audio.unlock();
      if (race.state === 'title') {
        attract = false;
        placeGrid();
        race.startCountdown();
        lastLights = 3;
      }
    }
    if (input.wasPressed('r') || input.wasPressed('R')) {
      if (race.state === 'finished' || race.state === 'racing' || race.state === 'countdown') {
        placeGrid();
        race.startCountdown();
        lastLights = 3;
      }
    }
    if (input.wasPressed('p') || input.wasPressed('P')) {
      if (race.state === 'racing') race.state = 'paused';
      else if (race.state === 'paused') race.state = 'racing';
    }
    if (input.wasPressed('m') || input.wasPressed('M')) audio.setMuted(!audio.muted);
    if (input.wasPressed(' ') || input.wasPressed('ArrowUp') || input.wasPressed('w')) attract = false;
    if (race.state === 'paused') {
      ctx.fillStyle = 'rgba(16, 18, 24, 0.6)';
      ctx.fillRect(0, 0, FIELD.w, FIELD.h);
      ctx.fillStyle = TOKENS.hudText;
      ctx.font = `bold 40px ${TOKENS.face}`;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — press P to resume', FIELD.w / 2, FIELD.h / 2);
    } else {
      renderer.render(game);
    }
    input.endFrame();
  }
  requestAnimationFrame(frame);
}

// Debug hook (read-only state dump for playtesting; no network, no eval).
window.__dbg = () => ({
  state: race.state,
  time: Math.round(race.time * 100) / 100,
  cars: cars.map((c) => ({
    n: c.name, lap: c.lap, prog: Math.round(c.progress),
    tot: Math.round(c.totalProgress), x: Math.round(c.x), y: Math.round(c.y),
    spd: Math.round(c.speed), idx: c.trackIndex,
  })),
});

// Status line for screen readers (never shown).
const status = document.getElementById('status');
if (status) status.textContent = 'EMBER APEX: top-down circuit racer. Three laps, four cars. Drive with WASD or arrow keys, Space to drift.';
