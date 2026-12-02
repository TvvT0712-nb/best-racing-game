[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/TvvT0712-nb/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/TvvT0712-nb/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Emberline GP — a three-lap sunset circuit racer

You are the rookie in the red Ember, lined up on the Emberline Circuit at
dusk with three rivals: Vex in the blue Comet, Marlowe in the yellow
Boulder, Kestrel in the green Wren. Three laps, one hairpin that bites,
cyan boost pads on the straights, and a field that rubber-bands to stay
close until the flag.

## How to play

- **WASD / arrows** — drive; **SPACE** — brake
- **P** — pause, **M** — mute, **R** — restart
- **1–4 or click** — pick your car on the title screen; **Enter / click START** — race

## The loop

Brake early for the hairpin, ride the boost pads, and drift the fast
kinks without scrubbing all your speed — drift too hard and the tyres
smoke, the car slides wide, and the grass eats your pace. Your best
three-lap time is saved in your browser.

## What is in this repo

- `game/` — the whole game, plain static files, no build step:
  `index.html` plus `src/` modules with one job each (track geometry,
  car physics, race state, rival AI, input, synthesised audio, renderer,
  state machine, bootstrap).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `serve.ts` — a tiny local static server: `node serve.ts` plays the game
  at http://localhost:8080.
- `screenshots/` — three real renders of the game in a browser.
- `tests/` — node tests for the track, the car physics and the race rules:
  `node --test tests/*.test.mjs`.
