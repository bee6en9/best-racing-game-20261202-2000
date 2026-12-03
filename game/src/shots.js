// Screenshot staging behind ?shot=start|play|battle|finish. Each scene plays
// the real rules forward from a fresh race for a fixed number of steps, with
// the player car driven by the same autopilot steering the rivals use — so
// every frame is what a short race really looks like, and the same seed
// always gives the same frame.
//
// The play scene is caught mid-drift: the handbrake goes on as the player
// enters the S-curve and the frame is taken while the slide is still live,
// so the skid marks, the smoke and the DRIFT! tag are all real.

import { STEP } from './config.js';
import { createRace, startCountdown, stepRace, RACE_FINISHED } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY } from './render.js';
import { addSkid, addSmoke, stepParticles } from './particles.js';

const START_SECONDS = 2.2;
const BATTLE_SECONDS = 22;
const FINISH_LIMIT_SECONDS = 400;
// S-curve sample window (the dip between the top straight and the hairpin).
const DRIFT_FROM_INDEX = 400;
const DRIFT_TO_INDEX = 500;
const DRIFT_CAPTURE_SECONDS = 0.5;
const IDLE_INPUT = { throttle: 0, brake: 0, steer: 0, drift: false };

/** Run the countdown for a fixed time so the lights are lit on the grid. */
function runCountdown(race, seconds) {
  startCountdown(race);
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, IDLE_INPUT, STEP, false);
}

/** Lay the drift evidence for this step: skid marks at the rear wheels and
// a puff of smoke behind the car. */
function layDriftEvidence(race, particles) {
  const p = race.player;
  if (!p.drifting) return;
  const back = -11;
  const bx = p.x + Math.cos(p.angle) * back;
  const by = p.y + Math.sin(p.angle) * back;
  const sideX = Math.sin(p.angle + Math.PI / 2);
  const sideY = Math.cos(p.angle + Math.PI / 2);
  addSkid(particles, bx - sideX * 6, by - sideY * 6, p.angle, 1);
  addSkid(particles, bx + sideX * 6, by + sideY * 6, p.angle, 1);
  addSmoke(particles, bx, by, -Math.cos(p.angle) * p.forward, -Math.sin(p.angle) * p.forward);
}

/** Run the race forward with the autopilot driving the player, for a fixed
// number of seconds. */
function runRace(race, seconds, particles) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, IDLE_INPUT, STEP, true, false);
    layDriftEvidence(race, particles);
    stepParticles(particles, STEP);
    if (race.phase === RACE_FINISHED) break;
  }
}

/** Run until the player has been drifting through the S-curve for
// DRIFT_CAPTURE_SECONDS, then stop mid-slide so the frame catches the drift
// live. Falls back to a fixed cap so the scene always terminates. */
function runDriftScene(race, particles) {
  let driftTime = 0;
  let drifted = false;
  const cap = Math.floor(40 / STEP);
  for (let i = 0; i < cap; i += 1) {
    const inCurve = race.player.trackIndex >= DRIFT_FROM_INDEX && race.player.trackIndex <= DRIFT_TO_INDEX;
    stepRace(race, IDLE_INPUT, STEP, true, inCurve);
    layDriftEvidence(race, particles);
    stepParticles(particles, STEP);
    if (race.player.drifting) {
      drifted = true;
      driftTime += STEP;
      if (driftTime >= DRIFT_CAPTURE_SECONDS) break;
    }
    if (race.phase === RACE_FINISHED) break;
  }
  return drifted;
}

/**
 * Set `race` to the named scene and return the screen to draw over it and
 * the best time to show. Unknown names fall back to the start scene.
 */
export function stageShot(name, race, particles, random) {
  if (name === 'play') {
    runCountdown(race, 3 * 0.62 + 0.1);
    runDriftScene(race, particles);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'battle') {
    runCountdown(race, 3 * 0.62 + 0.1);
    runRace(race, BATTLE_SECONDS, particles);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    runCountdown(race, 3 * 0.62 + 0.1);
    runRace(race, FINISH_LIMIT_SECONDS, particles);
    return { screen: race.phase === RACE_FINISHED ? SCREEN_FINISH : SCREEN_PLAY, best: 0 };
  }
  // start: cars on the grid, countdown lights glowing.
  runCountdown(race, 1.5);
  return { screen: SCREEN_COUNTDOWN, best: 0 };
}

export { createRace };
