// Emberline GP bootstrap: size the canvas, build the game, run the loop,
// and honour ?shot=start|play|end for deterministic screenshots.
import { createGame, VIEW_W, VIEW_H } from './game.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const game = createGame(canvas);
const status = document.getElementById('status');

function describeState() {
  const { race, player, cars } = game.state;
  const pos = game.view().position;
  return `Emberline GP — ${race.phase}. Lap ${Math.min(player.lap + 1, race.laps)} of ${race.laps}, position ${pos} of ${cars.length}, speed ${Math.round(Math.abs(player.speed) * 3.6)} kilometres per hour.`;
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.poseForShot(shot);
  game.frame(0);
  status.textContent = describeState();
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.frame(dt);
    status.textContent = describeState();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Probe for the screenshot tool and for anyone driving the game.
window.__emberline = {
  get state() {
    return game.state;
  },
  get screen() {
    return game.state.race.phase;
  },
  startRace: () => game.startRace(),
  poseForShot: (name) => game.poseForShot(name),
  frame: (dt) => game.frame(dt),
};
