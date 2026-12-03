// EMBER CIRCUIT — boot and the one loop. Input is read every frame, the race
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between five
// screens: title, countdown, play, paused and finish.
//
// ?seed=N fixes the rivals and the decorations. ?shot=start|play|battle|
// finish (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { FIELD, STEP, COUNTDOWN, FEEL, BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, buildDecorations } from './track.js';
import { createRace, startCountdown, stepRace, formatTime, RACE_COUNTDOWN, RACE_FINISHED, RACE_RUNNING, RACE_TITLE } from './race.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE } from './input.js';
import { createRenderer, drawFrame, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_FINISH } from './render.js';
import { createParticles, addSkid, addSmoke, addSparks, addSpeedLine, addTrauma, hitStop, shakeOffset, stepParticles } from './particles.js';
import { createAudio, ensureAudio, updateEngine, updateSkid, playLapChime, playScrape, playGo, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = buildTrack();
const decorations = buildDecorations(track, random);
const race = createRace(track, random);
// Debug handle for playtesting (read-only from the console).
window.__emberRace = race;
const renderer = createRenderer(canvas, track, decorations, random);
const particles = createParticles();
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time lasts this visit only.
  }
}

function announce(text) {
  status.textContent = text;
}

function runShot(name) {
  renderer.resize();
  const scene = stageShot(name, race, particles, random);
  // Settle the particles once so skid marks from the staged drive are visible.
  let painted = 0;
  function paint() {
    const shake = { x: 0, y: 0 };
    drawFrame(renderer, { race, particles, screen: scene.screen, shake, time: 0, bestMs: scene.best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let simTime = 0;
  let lastLapShown = 0;

  function screenForRace() {
    if (race.phase === RACE_TITLE) return SCREEN_TITLE;
    if (race.phase === RACE_COUNTDOWN) return SCREEN_COUNTDOWN;
    if (race.phase === RACE_FINISHED) return SCREEN_FINISH;
    return SCREEN_PLAY;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const realDt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.takeActions();

    if (actions.has(ACTION_MUTE)) {
      ensureAudio(audio);
      toggleMute(audio);
    }

    if (screen === SCREEN_TITLE) {
      if (actions.has(ACTION_CONFIRM)) {
        ensureAudio(audio);
        startCountdown(race);
        screen = SCREEN_COUNTDOWN;
        announce('Race starting. Three laps, four cars.');
      }
    } else if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      if (actions.has(ACTION_PAUSE)) {
        screen = SCREEN_PAUSED;
      } else if (actions.has(ACTION_RESTART)) {
        startCountdown(race);
        screen = SCREEN_COUNTDOWN;
      } else {
        // Hit-stop freezes the simulation, not the frame: the loop keeps
        // painting while the world waits out the freeze.
        if (particles.hitStop > 0) {
          particles.hitStop -= realDt;
        } else {
          accumulator += realDt;
          while (accumulator >= STEP) {
            accumulator -= STEP;
            simTime += STEP;
            const driving = input.read();
            const events = stepRace(race, driving, STEP, false);
            for (const event of events) {
              if (event.type === 'go') playGo(audio);
              if (event.type === 'lap') {
                playLapChime(audio, event.lap > 3);
                if (event.lap === 2) announce('Lap 2 of 3.');
                if (event.lap === 3) announce('Final lap.');
              }
              if (event.type === 'scrape') {
                const hard = event.tier === 2;
                addTrauma(particles, hard ? 0.55 : 0.28);
                hitStop(particles, hard ? FEEL.hitStopHard : FEEL.hitStopLight);
                addSparks(particles, event.x, event.y, hard ? 14 : 6, random);
                playScrape(audio, hard);
              }
              if (event.type === 'offtrack') announce('Off track. Ease back onto the asphalt.');
            }
            // Drift juice: skid marks at the rear wheels, smoke, and a skid
            // sound that follows the slide.
            const p = race.player;
            if (p.drifting) {
              const back = -11;
              const bx = p.x + Math.cos(p.angle) * back;
              const by = p.y + Math.sin(p.angle) * back;
              const side = Math.sin(p.angle + Math.PI / 2);
              const sideY = Math.cos(p.angle + Math.PI / 2);
              addSkid(particles, bx - side * 6, by - sideY * 6, p.angle, 1);
              addSkid(particles, bx + side * 6, by + sideY * 6, p.angle, 1);
              addSmoke(particles, bx, by, -Math.cos(p.angle) * p.forward, -Math.sin(p.angle) * p.forward);
            }
            updateSkid(audio, p.drifting ? 1 : 0);
            updateEngine(audio, Math.min(1, Math.abs(p.speed) / 340), race.lap, race.position);
            if (p.speed > 380 && Math.random() < 0.3) {
              const a = Math.random() * Math.PI * 2;
              addSpeedLine(particles, p.x + Math.cos(a) * 260, p.y + Math.sin(a) * 260, a + Math.PI);
            }
            screen = screenForRace();
            if (screen === SCREEN_FINISH && race.player.finishTime) {
              if (!best || race.player.finishTime < best) {
                best = race.player.finishTime;
                saveBest(best);
              }
              announce(`Finished P${race.position} in ${formatTime(race.player.finishTime)}.`);
            }
          }
        }
        stepParticles(particles, realDt);
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions.has(ACTION_PAUSE) || actions.has(ACTION_CONFIRM)) screen = screenForRace();
      else if (actions.has(ACTION_RESTART)) {
        startCountdown(race);
        screen = SCREEN_COUNTDOWN;
      }
    } else if (screen === SCREEN_FINISH) {
      if (actions.has(ACTION_CONFIRM) || actions.has(ACTION_RESTART)) {
        const fresh = createRace(track, createRandom(seed));
        Object.assign(race, fresh);
        startCountdown(race);
        screen = SCREEN_COUNTDOWN;
      }
    }

    const shake = shakeOffset(particles, simTime, FEEL.maxShakeX, FEEL.maxShakeY);
    drawFrame(renderer, { race, particles, screen, shake, time: simTime, bestMs: best });
    if (race.lastLapMs !== lastLapShown) lastLapShown = race.lastLapMs;
  }

  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  announce('Ember Circuit. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
