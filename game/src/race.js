// EMBER APEX — race state: countdown, laps, timing, positions, finish.
// The only file that knows what "lap 2 of 3" means. Cars report progress;
// this file turns progress into laps, gaps and results.

import { RACE } from './config.js';

export class Race {
  constructor(track, cars, player) {
    this.track = track;
    this.cars = cars;
    this.player = player;
    this.state = 'title'; // title | countdown | racing | finished
    this.countdown = 0;
    this.time = 0;
    this.lapStart = 0;
    this.lastLap = 0;
    this.bestLap = 0;
    this.results = null; // filled at finish: [{car, time, position}]
    this.wrongWay = false;
    this._prevProgress = new Map();
    for (const c of cars) this._prevProgress.set(c, c.progress);
  }

  startCountdown() {
    this.state = 'countdown';
    this.countdown = RACE.countdownSeconds;
    this.time = 0;
    this.lapStart = 0;
    this.lastLap = 0;
    this.bestLap = 0;
    this.results = null;
    for (const c of this.cars) {
      c.lap = 1;
      c.finished = false;
      c.finishTime = 0;
      c.totalProgress = c.progress;
      c.started = false; // the first line crossing starts lap 1 (it does
      // not complete one: the grid sits behind the line)
      this._prevProgress.set(c, c.progress);
    }
  }

  // Countdown lights: 3, 2, 1, then GO. Returns the light count lit
  // (3/2/1/0) or -1 once racing.
  countdownLights() {
    if (this.state !== 'countdown') return this.state === 'racing' ? -1 : 3;
    return Math.ceil(this.countdown);
  }

  step(dt) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.time = 0;
        this.lapStart = 0;
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.time += dt;
    const L = this.track.length;
    for (const c of this.cars) {
      const prev = this._prevProgress.get(c);
      const cur = c.progress;
      // Crossed the start line forward: prev near the end, cur near 0.
      if (prev > L * 0.75 && cur < L * 0.25) {
        if (!c.started) {
          // First crossing after the start: lap 1 begins here.
          c.started = true;
          if (c === this.player) this.lapStart = this.time;
        } else {
          c.lap++;
          if (c === this.player) {
            const lapTime = this.time - this.lapStart;
            this.lastLap = lapTime;
            if (this.bestLap === 0 || lapTime < this.bestLap) this.bestLap = lapTime;
            this.lapStart = this.time;
          }
          if (c.lap > RACE.lapCount && !c.finished) {
            c.finished = true;
            c.finishTime = this.time;
          }
        }
      } else if (prev < L * 0.25 && cur > L * 0.75) {
        // Crossed backward: wrong way (only the player gets the warning).
        c.lap = Math.max(1, c.lap - 1);
        if (c === this.player) this.wrongWay = true;
      }
      c.totalProgress = (c.lap - 1) * L + cur;
      this._prevProgress.set(c, cur);
    }
    if (this.player.finished) this.finish();
  }

  // Positions by total race distance; gap to the car ahead in seconds.
  positions() {
    const order = [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    return order.map((car, i) => {
      let gap = 0;
      if (i > 0) {
        const ahead = order[i - 1];
        const dist = ahead.totalProgress - car.totalProgress;
        const spd = Math.max(60, Math.abs(car.speed));
        gap = dist / spd;
      }
      return { car, position: i + 1, gap };
    });
  }

  playerPosition() {
    return this.positions().find((p) => p.car === this.player);
  }

  finish() {
    if (this.state === 'finished') return;
    this.state = 'finished';
    const order = this.positions();
    // Anyone who hasn't finished gets an estimated time from progress.
    this.results = order.map((p) => ({
      car: p.car,
      position: p.position,
      time: p.car.finished ? p.car.finishTime : this.time + (p.car.totalProgress < this.player.totalProgress ? 4 + p.gap : 0),
      gap: p.gap,
    }));
  }

  reset(cars) {
    this.state = 'title';
    this.time = 0;
    this.results = null;
    this.lastLap = 0;
    this.bestLap = 0;
    for (const c of cars) {
      c.lap = 1;
      c.finished = false;
      c.finishTime = 0;
      c.started = false;
      c.totalProgress = c.progress;
      this._prevProgress.set(c, c.progress);
    }
  }
}

// Format seconds as M:SS.mmm (HUD + results).
export function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

// Format a gap as +S.SSS.
export function fmtGap(g) {
  if (!g || g <= 0.01) return '';
  return `+${g.toFixed(3)}`;
}
