// Emberline GP state machine: title -> countdown -> racing -> finished.
// Owns the cars, the AI drivers, collisions, boost pads, skid marks and
// smoke; render.js only draws the state this module builds.
import { buildTrack, EMBERLINE_POINTS, TRACK_WIDTH } from './track.js';
import { makeCar, stepCar, CAR_STATS } from './car.js';
import { makeRace, updateRaceProgress, racePositions, positionOf } from './race.js';
import { makeAiDriver, driveAi } from './ai.js';
import { makeInput, attachInput, carInputFrom } from './input.js';
import { makeAudio, ensureAudio, updateEngineSound, beep, toggleMute } from './audio.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { makeRng } from './random.js';

const BEST_KEY = 'emberline-best-total';
const RIVAL_NAMES = ['Vex', 'Marlowe', 'Kestrel'];
const RIVAL_KINDS = ['comet', 'boulder', 'wren'];

export function createGame(canvas) {
  const track = buildTrack(EMBERLINE_POINTS, TRACK_WIDTH);
  const race = makeRace(track, 3);
  const input = makeInput();
  attachInput(input, canvas);
  const audio = makeAudio();

  const state = {
    track,
    race,
    cars: [],
    drivers: [],
    player: null,
    scenery: track.scenery(7),
    skids: [],
    particles: [],
    cam: { shake: 0, visible: () => true },
    time: 0,
    paused: false,
    selectedKind: 'ember',
    bestTotal: readBest(),
    playerAuto: false,
    input,
    audio,
    canvas,
    standings: [],
    carColors: Object.fromEntries(Object.entries(CAR_STATS).map(([k, v]) => [k, v.color])),
    carCards: [],
    startButton: null,
    againButton: null,
  };

  function readBest() {
    try {
      const raw = window.localStorage.getItem(BEST_KEY);
      return raw === null ? null : Number(raw);
    } catch {
      return null;
    }
  }

  function saveBest(total) {
    try {
      if (state.bestTotal === null || total < state.bestTotal) {
        state.bestTotal = total;
        window.localStorage.setItem(BEST_KEY, String(total));
      }
    } catch {
      // Best time is a nicety; the race still counts without it.
    }
  }

  function placeOnGrid(car, row, side) {
    const s = track.length - 34 - row * 30;
    const p = track.pointAt(s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    car.x = p.x + nx * side * 22;
    car.y = p.y + ny * side * 22;
    car.angle = p.angle;
    car.speed = 0;
    car.s = s;
    car.lap = 0;
    car.total = 0;
    car.maxS = 0;
    car.armed = false;
    car.finished = false;
    car.finishTime = null;
    car.wrongWay = false;
    car.lastLapTime = null;
    car.bestLapTime = null;
    car.lapStart = 0;
    car.drift = 0;
    car.boost = 0;
    car.spin = 0;
    car.padCooldown = 0;
  }

  function startRace() {
    const kinds = [state.selectedKind, ...RIVAL_KINDS];
    const names = ['You', ...RIVAL_NAMES];
    state.cars = kinds.map((kind, i) => {
      const car = makeCar(kind, names[i]);
      car.number = String(i + 1);
      return car;
    });
    state.drivers = state.cars.map((car, i) => makeAiDriver(car, 0.9 + i * 0.015));
    // Shuffle the grid a little so the player does not always start last.
    const order = [2, 0, 3, 1];
    state.cars.forEach((car, i) => {
      const slot = order[i];
      placeOnGrid(car, Math.floor(slot / 2), slot % 2 === 0 ? -1 : 1);
    });
    state.player = state.cars[0];
    state.drivers[0].skill = 1.0;
    state.skids = [];
    state.particles = [];
    state.standings = [];
    race.phase = 'countdown';
    race.countdown = 3.2;
    race.time = 0;
    state.paused = false;
    state.time = 0;
  }

  function finishRace() {
    race.phase = 'finished';
    state.standings = racePositions(race, state.cars);
    if (state.player.finished) saveBest(state.player.finishTime);
    beep(audio, 880, 0.4, 'sine', 0.22);
    window.setTimeout(() => beep(audio, 1174, 0.5, 'sine', 0.2), 180);
  }

  function wallClamp(car) {
    const lat = track.lateral(car.x, car.y, car.s);
    const limit = track.width / 2 - 13;
    if (Math.abs(lat) <= limit) {
      car.offTrack = Math.abs(lat) > track.width / 2;
      return;
    }
    const p = track.pointAt(car.s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const push = Math.abs(lat) - limit;
    const side = lat > 0 ? 1 : -1;
    car.x -= nx * side * push;
    car.y -= ny * side * push;
    car.offTrack = false;
    // Only a real impact into the wall costs speed and spins the car.
    // Sliding along the wall just scrubs a little: grinding the barrier
    // at 2 m/s forever is no fun for anyone.
    const vx = Math.cos(car.angle) * car.speed;
    const vy = Math.sin(car.angle) * car.speed;
    const outward = (vx * nx + vy * ny) * side;
    if (outward > 8) {
      car.speed *= 0.55;
      if (outward > 30) {
        car.spin = 0.45;
        state.cam.shake = 1;
        beep(audio, 70, 0.18, 'square', 0.16);
      }
    } else {
      car.speed *= 0.995;
    }
  }

  function collideCars() {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 38) {
          // Separate fully, with a small margin, so a lingering overlap
          // cannot tax both cars' speed frame after frame.
          const ux = dx / d;
          const uy = dy / d;
          const push = (38 - d) / 2 + 0.5;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          // Impulse only while the cars are actually closing: remove the
          // approaching component with a little restitution, and leave
          // side-by-side contact speed-neutral.
          const avx = Math.cos(a.angle) * a.speed;
          const avy = Math.sin(a.angle) * a.speed;
          const bvx = Math.cos(b.angle) * b.speed;
          const bvy = Math.sin(b.angle) * b.speed;
          const closing = (bvx - avx) * ux + (bvy - avy) * uy;
          if (closing < 0) {
            const impulse = (-(1 + 0.4) * closing) / 2;
            const an = Math.cos(a.angle) * ux + Math.sin(a.angle) * uy;
            const bn = Math.cos(b.angle) * ux + Math.sin(b.angle) * uy;
            a.speed -= impulse * an;
            b.speed += impulse * bn;
          }
        }
      }
    }
  }

  function checkBoostPads(car, dt) {
    car.padCooldown = Math.max(0, (car.padCooldown || 0) - dt);
    if (car.padCooldown > 0 || car.boost > 0) return;
    for (const pad of track.boostPads()) {
      let ds = Math.abs(car.s - pad.s);
      ds = Math.min(ds, track.length - ds);
      if (ds < 12 && Math.abs(track.lateral(car.x, car.y, car.s)) < track.width / 2) {
        car.boost = 1.3;
        car.padCooldown = 6;
        if (car === state.player) beep(audio, 1320, 0.16, 'sine', 0.16);
      }
    }
  }

  function addSkidAndSmoke(car, dt) {
    const rearX = car.x - Math.cos(car.angle) * 16;
    const rearY = car.y - Math.sin(car.angle) * 16;
    const hardBrake = car.speed > 40 && input.down && car === state.player;
    if (car.drift > 0.25 || hardBrake) {
      const px = Math.cos(car.angle + Math.PI / 2);
      const py = Math.sin(car.angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        const wx = rearX + px * side * 9;
        const wy = rearY + py * side * 9;
        state.skids.push({ x1: wx, y1: wy, x2: wx - Math.cos(car.angle) * car.speed * dt * 1.4, y2: wy - Math.sin(car.angle) * car.speed * dt * 1.4, life: 1 });
      }
      if (state.particles.length < 240) {
        state.particles.push({
          x: rearX + (Math.random() - 0.5) * 14,
          y: rearY + (Math.random() - 0.5) * 14,
          r: 7 + Math.random() * 6,
          life: 1,
        });
      }
    }
    if (state.skids.length > 420) state.skids.splice(0, state.skids.length - 420);
  }

  function step(dt) {
    state.time += dt;
    if (race.phase === 'title') {
      handleTitleClicks();
      return;
    }
    if (race.phase === 'finished') {
      handleAgainClicks();
      return;
    }
    if (state.paused) return;
    if (race.phase === 'countdown') {
      const prev = Math.ceil(race.countdown);
      race.countdown -= dt;
      const now = Math.ceil(race.countdown);
      if (now !== prev && race.countdown > 0) beep(audio, 440, 0.1, 'square', 0.14);
      if (race.countdown <= 0) {
        race.phase = 'racing';
        race.time = 0;
        for (const car of state.cars) car.lapStart = 0;
        beep(audio, 880, 0.3, 'square', 0.18);
      }
      return;
    }
    // Racing.
    race.time += dt;
    const playerLapBefore = state.player.lap;
    for (let i = 0; i < state.cars.length; i++) {
      const car = state.cars[i];
      if (car.finished) continue;
      let cmd;
      if (car === state.player && !state.playerAuto) {
        cmd = carInputFrom(input);
        // SPACE is a second brake pedal.
        if (input.space) cmd.brake = 1;
      } else {
        cmd = driveAi(state.drivers[i], track, state.cars, state.player, dt);
      }
      stepCar(car, cmd, dt);
      wallClamp(car);
      checkBoostPads(car, dt);
      addSkidAndSmoke(car, dt);
      const s = track.nearestProgress(car.x, car.y, car.s);
      updateRaceProgress(race, car, s, race.time);
    }
    collideCars();
    if (state.player.lap !== playerLapBefore && state.player.lap < race.laps) {
      beep(audio, 660, 0.12, 'sine', 0.16);
    }
    // Decay effects.
    for (const m of state.skids) m.life -= dt * 0.12;
    state.skids = state.skids.filter((m) => m.life > 0);
    for (const p of state.particles) p.life -= dt * 1.4;
    state.particles = state.particles.filter((p) => p.life > 0);
    state.cam.shake = Math.max(0, state.cam.shake - dt * 2.2);
    updateEngineSound(audio, Math.abs(state.player.speed), state.player.stats.topSpeed, state.player.drift > 0.3, true);
    if (state.player.finished && race.phase === 'racing') {
      finishRace();
    }
  }

  function inside(rect, x, y) {
    return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function handleTitleClicks() {
    const click = input.clicked;
    if (!click) return;
    input.clicked = null;
    ensureAudio(audio);
    for (const card of state.carCards) {
      if (inside(card, click.x, click.y)) {
        state.selectedKind = card.kind;
        beep(audio, 520, 0.07, 'sine', 0.12);
        return;
      }
    }
    if (inside(state.startButton, click.x, click.y)) startRace();
  }

  function handleAgainClicks() {
    const click = input.clicked;
    if (!click) return;
    input.clicked = null;
    if (inside(state.againButton, click.x, click.y)) startRace();
  }

  function keydown(e) {
    if (e.code === 'Space') {
      input.space = true;
      if (race.phase === 'title') {
        ensureAudio(audio);
        startRace();
      }
      e.preventDefault();
      return;
    }
    if (e.code === 'Enter' && race.phase === 'title') {
      ensureAudio(audio);
      startRace();
      return;
    }
    if (e.code === 'KeyP' && (race.phase === 'racing' || race.phase === 'countdown')) {
      state.paused = !state.paused;
      return;
    }
    if (e.code === 'KeyM') {
      toggleMute(audio);
      return;
    }
    if (e.code === 'KeyR' && race.phase !== 'title') {
      startRace();
      return;
    }
    if (race.phase === 'title') {
      const kinds = ['ember', 'comet', 'boulder', 'wren'];
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0) state.selectedKind = kinds[idx];
    }
  }

  function keyup(e) {
    if (e.code === 'Space') input.space = false;
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);

  // Start on the title screen with the grid parked for the backdrop.
  startRace();
  race.phase = 'title';
  race.time = 0;
  for (const car of state.cars) {
    car.s = track.length - 34;
    car.armed = false;
    car.lap = 0;
  }

  function view() {
    return {
      track,
      race,
      cars: state.cars,
      player: state.player,
      scenery: state.scenery,
      skids: state.skids,
      particles: state.particles,
      cam: state.cam,
      time: state.time,
      paused: state.paused,
      position: positionOf(race, state.cars, state.player),
      standings: state.standings,
      selectedKind: state.selectedKind,
      carColors: state.carColors,
      bestTotal: state.bestTotal,
      carCards: state.carCards,
      startButton: state.startButton,
      againButton: state.againButton,
    };
  }

  function frame(dt) {
    step(dt);
    const ctx = canvas.getContext('2d');
    const v = view();
    draw(ctx, v);
    // Keep the mutable rects the click handlers read.
    state.carCards = v.carCards || state.carCards;
    state.startButton = v.startButton || state.startButton;
    state.againButton = v.againButton || state.againButton;
  }

  // Deterministic poses for screenshots (?shot=start|play|end&seed=1).
  function poseForShot(shot) {
    const rng = makeRng(11);
    if (shot === 'start') {
      startRace();
      race.countdown = 2.05; // one red light lit, cars on the grid
      return;
    }
    if (shot === 'play') {
      startRace();
      race.phase = 'racing';
      race.countdown = 0;
      state.playerAuto = true;
      // Simulate 42 seconds of racing at a fixed step.
      for (let i = 0; i < 2520; i++) step(1 / 60);
      state.playerAuto = false;
      // Freeze mid-corner with the pack close: pull the rivals' progress
      // to within a few car lengths of the player, recomputing their poses
      // from the track so the screenshot shows a real fight, not a spread field.
      const spread = [-48, 22, 52];
      state.cars.forEach((car, i) => {
        if (car === state.player) return;
        const s = state.player.s + spread[i - 1];
        const p = track.pointAt(s);
        const nx = Math.cos(p.angle + Math.PI / 2);
        const ny = Math.sin(p.angle + Math.PI / 2);
        const side = i % 2 === 0 ? -1 : 1;
        car.s = ((s % track.length) + track.length) % track.length;
        car.x = p.x + nx * side * 26;
        car.y = p.y + ny * side * 26;
        car.angle = p.angle;
        car.total = car.lap * track.length + car.s;
      });
      return;
    }
    if (shot === 'end') {
      startRace();
      race.phase = 'racing';
      const times = [176.42, 181.9, 184.05, 189.77];
      const order = [state.cars[0], state.cars[2], state.cars[1], state.cars[3]];
      order.forEach((car, i) => {
        car.finished = true;
        car.finishTime = times[i];
        car.lap = 3;
        const p = track.pointAt(40 + i * 26);
        car.x = p.x;
        car.y = p.y + (i % 2 === 0 ? -24 : 24);
        car.angle = p.angle;
        car.speed = 0;
      });
      race.time = 189.77;
      finishRace();
      return;
    }
    void rng;
  }

  return {
    state,
    startRace,
    step,
    frame,
    poseForShot,
    view,
  };
}

export { VIEW_W, VIEW_H };
