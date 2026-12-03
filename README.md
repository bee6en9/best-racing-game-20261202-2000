# EMBER APEX — Sunset Circuit Racer

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bee6en9/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bee6en9/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

Top-down circuit racer for the [best-racing-game-20261202-2000](https://make.fun/c/best-racing-game-20261202-2000) bounty on make.fun. Three laps, four cars, one desert-dusk circuit: a long start straight, a tight right hairpin, a top straight with an S-chicane, and a sweeping left hairpin. Drift with the handbrake, brake early for the hairpins, and keep the field tight — the AI rubber-bands so the battle never spreads out.

## Play

```sh
node serve.ts --port 8905
# open http://localhost:8905
```

- **WASD / arrow keys** — drive (up = throttle, down = brake/reverse)
- **Space** — handbrake drift (skid marks + smoke, keeps speed through corners)
- **Mouse** — hold to throttle, steer follows the pointer
- **Enter / click** — start · **R** — restart · **P** — pause · **M** — mute

## What is in the game

- **A track with a shape you remember**: hairpin + S-chicane + long straight, red/white curbs, checkered start line, brake-zone chevrons, grandstands, tyre stacks and scrub — the whole circuit visible in one frame.
- **Four cars that differ by silhouette, not just colour**: ember-orange player wedge, cyan dart, magenta arrow, yellow brick GT. Each has its own handling line and number roundel.
- **A real race**: 3 laps, live positions P1–P4, gap to the car ahead, lap timer, last/best lap, countdown lights on a start gantry, checkered finish with a results panel.
- **Feel you can see without sound**: drift smoke, skid marks that persist, sparks and screen shake on wall scrapes, speed lines at full throttle, off-track slowdown with a warning.
- **Sound, synthesized in code**: engine hum that follows speed, skid noise, lap chimes, countdown beeps, finish fanfare (WebAudio, no audio files).

## Build

Pure Canvas 2D + ES modules, no build step, no network requests, no libraries. Source is split one task per file (`game/src/`): `config.js` (tuning + palette tokens), `track.js` (spline circuit + decor + minimap), `car.js` (arcade physics), `opponents.js` (AI + rubber-banding), `race.js` (laps/timing/positions), `particles.js` (skids/smoke/sparks), `audio.js` (WebAudio synth), `input.js`, `render.js` (world + cars + HUD), `shots.js` (staged screenshots + autopilot), `main.js` (fixed-timestep loop + state machine).

Screenshots are staged renders of the real game (`?shot=start|play|battle|finish`), taken in a real browser.

## License

MIT — see [LICENSE](LICENSE).
