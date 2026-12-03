# EMBER CIRCUIT — Top-Down Circuit Racing

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bee6en9/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bee6en9/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down circuit racer built for the make.fun **best-racing-game** bounty. Three laps of a hand-shaped circuit — hairpin, S-curve, long straight — against three rivals who rubber-band to keep the field bunched. Brake early, drift the S-curve, beat the field.

## How to play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

- **↑ / W** accelerate — **↓ / S** brake / reverse — **← → / A D** steer
- **Space** handbrake drift (lays skid marks and smoke)
- **P** pause — **R** restart — **M** mute — **Enter** / click to start

The HUD shows lap (LAP 2/3), a big speed readout in km/h, race position (P1–P4), the gap to the car ahead, race time, best lap, and a live minimap. Off-track driving is slower, wall scrapes cost speed and throw sparks, and the engine note rises with every lap and every position gained.

## What is in the game

- `game/src/track.js` — the circuit: a closed Catmull-Rom loop, centreline, curbs, braking chevrons, start/finish line, decorations
- `game/src/car.js` — player physics: accel/brake/steer, drift, off-track drag, wall scrape
- `game/src/opponents.js` — rival AI: racing-line steering, corner speed, rubber-banding
- `game/src/race.js` — countdown, laps, timing, positions, gaps, results
- `game/src/render.js` — track, cars (four distinct silhouettes), HUD, minimap, finish panel
- `game/src/particles.js` — pooled skid marks, smoke, sparks, speed lines, trauma shake, hit-stop
- `game/src/audio.js` — WebAudio synth: engine hum, skid noise, lap chime, impact thud
- `game/src/input.js` — keyboard + pointer input with input buffering
- `game/src/random.js` — seeded RNG (mulberry32) for deterministic runs
- `game/src/shots.js` — `?shot=` staging: start / play / battle / finish, driven by the real autopilot
- `game/src/config.js` — tuning numbers and palette
- `game/src/main.js` — boot and the fixed-timestep loop

Everything is original: the circuit, the cars, the sound and the code are drawn and written for this entry. No assets were borrowed, no network requests are made — the game runs fully offline.

## Screenshots

Rendered live from the game itself (`?shot=` staging, seed 1):

1. `1-start.jpg` — the grid under the countdown lights
2. `2-play.jpg` — mid-race, drifting the S-curve
3. `3-battle.jpg` — a bunched field chasing P1
4. `4-finish.jpg` — the chequered flag and the results panel

## License

MIT — see [LICENSE](LICENSE).
