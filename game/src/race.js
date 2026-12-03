// Race state: the countdown, the laps, the timing and the positions. This
// module owns the rules of the race itself — everything else (physics, AI,
// rendering) just reports into it.
//
// Lap counting is checkpointed: a lap only counts after the car has passed
// the mid-track checkpoint, so cutting the start line backwards can never
// farm laps. Positions come from total progress (laps * track length +
// distance along the centreline), so a car a metre ahead on lap 2 always
// outranks a car a metre behind on lap 3's line.

import { COUNTDOWN, TOTAL_LAPS } from './config.js';
import { createCar, stepCar } from './car.js';
import { createRivals, stepRival, playerProgress } from './opponents.js';
import { gridSlot, pointAt, cornerSpeedLimit, brakingDistance } from './track.js';

export const RACE_TITLE = 'title';
export const RACE_COUNTDOWN = 'countdown';
export const RACE_RUNNING = 'running';
export const RACE_FINISHED = 'finished';

/** Fresh race: player on pole, rivals behind, clock at zero. */
export function createRace(track, random) {
  const playerSlot = gridSlot(track, 0);
  const player = createCar(playerSlot, track, {
    accel: 340,
    brake: 620,
    reverseMax: 120,
    topSpeed: 355,
    offTrackTop: 150,
    grip: 7.5,
    driftGrip: 2.4,
    steerRate: 2.55,
    driftSteerRate: 3.35,
    halfLength: 12,
    halfWidth: 6.5,
    drawLength: 30,
    drawWidth: 17,
  });
  player.name = 'YOU';
  player.colorKey = 'player';
  const rivals = createRivals(track, random);
  const cars = [player, ...rivals];
  for (const car of cars) {
    car.trackLength = track.length;
    car.lap = 1;
    car.progress = 0;
    car.finished = false;
    car.finishTime = null;
    car.lastLapMs = null;
    car.bestLapMs = null;
    car.lapStartMs = 0;
    car.checkpoint = false;
    car.prevIndex = 0;
    car.totalProgress = 0;
  }
  return {
    track,
    player,
    rivals,
    cars,
    phase: RACE_TITLE,
    countdownT: 0,
    lights: 0,
    timeMs: 0,
    raceMs: 0,
    lap: 1,
    position: 4,
    gapMs: 0,
    gapLabel: '',
    bestLapMs: null,
    lastLapMs: null,
    finished: false,
    results: [],
    events: [],
  };
}

/** Back to the grid: same cars, same seed, clock at zero. */
export function resetRace(race) {
  const fresh = createRace(race.track, () => 0.5);
  // Keep the rival skill wobble from the first build by copying the drivers.
  for (let i = 0; i < race.rivals.length; i += 1) {
    fresh.rivals[i].skill = race.rivals[i].skill;
    fresh.rivals[i].wobble = race.rivals[i].wobble;
  }
  Object.assign(race, fresh);
  race.phase = RACE_COUNTDOWN;
  race.countdownT = 0;
}

export function startCountdown(race) {
  race.phase = RACE_COUNTDOWN;
  race.countdownT = 0;
  race.lights = 0;
}

/** Format ms as M:SS.mmm for the HUD and the results panel. */
export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Format a gap in seconds with a sign, e.g. +1.234 / -0.512. */
export function formatGap(ms) {
  const sign = ms >= 0 ? '+' : '-';
  return `${sign}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

function updateProgress(car, track) {
  const n = track.points.length;
  const idx = car.trackIndex;
  // Wrap detection: jumping from the last samples back to the first means
  // the car crossed the start line; the reverse means it went backwards.
  if (car.prevIndex > n * 0.85 && idx < n * 0.15) car.crossed = 1;
  else if (car.prevIndex < n * 0.15 && idx > n * 0.85) car.crossed = -1;
  else car.crossed = 0;
  car.prevIndex = idx;
  // Mid-track checkpoint arms the lap counter.
  if (idx > n * 0.45 && idx < n * 0.55) car.checkpoint = true;
  // Distance along the centreline, negative only while the car still sits
  // just behind the start line on the grid (the last tenth of the samples),
  // so the opening order is honest. Any later sample is plain distance.
  car.progress = idx > n * 0.9 ? track.points[idx].dist - track.length : track.points[idx].dist;
  car.totalProgress = (car.lap - 1) * track.length + car.progress;
}

function finishCar(race, car) {
  car.finished = true;
  car.finishTime = race.raceMs;
  race.results.push({ name: car.name, colorKey: car.colorKey, timeMs: race.raceMs, bestLapMs: car.bestLapMs });
  if (car === race.player) race.finished = true;
}

/** Advance the race one fixed step. `playerInput` is the keyboard state;
 * when `autopilot` is set the player car is driven by the AI steering core
 * instead (screenshot staging). Returns the frame's event list. */
export function stepRace(race, playerInput, dt, autopilot, forceDrift) {
  race.events.length = 0;
  if (race.phase === RACE_COUNTDOWN) {
    race.countdownT += dt;
    const total = COUNTDOWN.lights * COUNTDOWN.lightTime;
    race.lights = Math.min(COUNTDOWN.lights, Math.floor(race.countdownT / COUNTDOWN.lightTime) + 1);
    if (race.countdownT >= total + 0.05) {
      race.phase = RACE_RUNNING;
      race.lights = 0;
      race.events.push({ type: 'go' });
    }
    return race.events;
  }
  if (race.phase !== RACE_RUNNING) return race.events;

  race.timeMs += dt * 1000;
  race.raceMs += dt * 1000;
  const stepEvents = { scraped: 0, driftAmount: 0, leftTrack: false, backOnTrack: false };

  // Player: keyboard or autopilot.
  let input = playerInput;
  if (autopilot) {
    const ahead = pointAt(race.track, race.player.trackIndex + 55);
    input = driveToward(race.player, ahead.x, ahead.y, 355, race.track);
    if (forceDrift) {
      // Staged slide: handbrake on, extra lock, the tail steps out.
      input.drift = true;
      input.steer = Math.max(-1, Math.min(1, input.steer + 0.4));
    }
  }
  if (!race.player.finished) stepCar(race.player, input, dt, race.track, stepEvents);
  if (stepEvents.scraped) race.events.push({ type: 'scrape', tier: stepEvents.scraped, x: race.player.x, y: race.player.y });
  if (stepEvents.driftAmount) race.events.push({ type: 'drift', amount: stepEvents.driftAmount });
  if (stepEvents.leftTrack) race.events.push({ type: 'offtrack' });
  if (stepEvents.backOnTrack) race.events.push({ type: 'ontrack' });

  // Rivals.
  for (const rival of race.rivals) {
    if (rival.finished) continue;
    const rivalInput = stepRival(rival, race.cars, race.player, race.track, race.timeMs / 1000, dt, stepEvents);
    stepCar(rival, rivalInput, dt, race.track, { scraped: 0 });
  }

  // Laps, timing, positions.
  for (const car of race.cars) {
    if (car.finished) continue;
    updateProgress(car, race.track);
    if (car.crossed === 1 && car.checkpoint) {
      car.checkpoint = false;
      const lapMs = race.raceMs - car.lapStartMs;
      car.lastLapMs = lapMs;
      if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lap += 1;
      car.lapStartMs = race.raceMs;
      if (car === race.player) {
        race.lap = Math.min(car.lap, TOTAL_LAPS);
        race.lastLapMs = lapMs;
        if (race.bestLapMs === null || lapMs < race.bestLapMs) race.bestLapMs = lapMs;
        race.events.push({ type: 'lap', lap: car.lap, lapMs });
      }
      if (car.lap > TOTAL_LAPS) finishCar(race, car);
    }
  }

  // Positions by total progress; the player gap is to the car directly ahead.
  const ordered = [...race.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  race.position = ordered.indexOf(race.player) + 1;
  if (race.position > 1) {
    const aheadCar = ordered[race.position - 2];
    const gapPx = aheadCar.totalProgress - race.player.totalProgress;
    const gapMs = (gapPx / Math.max(60, race.player.speed)) * 1000;
    race.gapMs = gapMs;
    race.gapLabel = `GAP ${formatGap(gapMs)}`;
  } else {
    const behind = ordered[1];
    const gapPx = race.player.totalProgress - behind.totalProgress;
    const gapMs = (gapPx / Math.max(60, race.player.speed)) * 1000;
    race.gapMs = -gapMs;
    race.gapLabel = `LEAD ${formatGap(gapMs)}`;
  }

  // The race ends for the player at the line. Give the field a couple of
  // seconds to sort itself out, then close the results by progress order so
  // the finish panel never waits on a slow rival.
  if (race.finished) {
    race.finishDelay = (race.finishDelay ?? 2.5) - dt;
    if (race.finishDelay <= 0) {
      const rest = race.cars.filter((c) => !c.finished).sort((a, b) => b.totalProgress - a.totalProgress);
      for (const car of rest) {
        car.finished = true;
        race.results.push({ name: car.name, colorKey: car.colorKey, timeMs: null, bestLapMs: car.bestLapMs });
      }
      closeRace(race);
    }
  }
  if (race.cars.every((c) => c.finished) && race.phase !== RACE_FINISHED) closeRace(race);
  return race.events;
}

/** Close the race: sort the results by time (unfinished cars last) and
// record the player's final position from that order, not from live progress.
// The HUD is frozen on those final numbers too: the live clock kept running
// through the finish delay (it showed the last car's time, not the player's)
// and the live position came from progress (a finished rival's frozen
// progress could still outrank the player), so both could contradict the
// results panel — and the speed readout kept showing the crossing speed
// of a car that had already stopped. */
function closeRace(race) {
  race.finalResults = [...race.results].sort((a, b) => (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity));
  race.finalPosition = race.finalResults.findIndex((r) => r.name === 'YOU') + 1;
  race.position = race.finalPosition;
  race.raceMs = race.player.finishTime;
  race.player.speed = 0;
  const ahead = race.finalResults[race.finalPosition - 2];
  const behind = race.finalResults[race.finalPosition];
  if (race.finalPosition > 1 && ahead && ahead.timeMs !== null) {
    race.gapMs = race.player.finishTime - ahead.timeMs;
    race.gapLabel = `GAP ${formatGap(race.gapMs)}`;
  } else if (race.finalPosition === 1 && behind && behind.timeMs !== null) {
    race.gapMs = -(behind.timeMs - race.player.finishTime);
    race.gapLabel = `LEAD ${formatGap(behind.timeMs - race.player.finishTime)}`;
  }
  race.phase = RACE_FINISHED;
}

/** Autopilot steering for the player car (shared core with the AI): brake
// for the corner ahead, then steer at a look-ahead point. */
function driveToward(car, targetX, targetY, topSpeed, track) {
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  let top = topSpeed;
  const cs = cornerSpeedLimit(track, car.trackIndex, 260, 2.55);
  if (cs.limit < top && cs.distancePx <= Math.max(60, brakingDistance(car.forward, cs.limit, 620))) {
    top = cs.limit;
  }
  return {
    throttle: car.forward < top ? 1 : 0,
    brake: car.forward > top + 20 ? 1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: false,
  };
}

export { playerProgress };
