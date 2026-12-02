// Tests for the race state machine: laps, checkpoints, positions,
// wrong-way detection and the finish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRace, updateRaceProgress, racePositions } from '../game/src/race.js';
import { buildTrack, EMBERLINE_POINTS, TRACK_WIDTH } from '../game/src/track.js';

const track = buildTrack(EMBERLINE_POINTS, TRACK_WIDTH);
const L = track.length;

function racer(progress, lap = 0) {
  return { s: progress, lap, total: lap * L + progress, finished: false, finishTime: null, maxS: progress, armed: true };
}

test('crossing the line after the mid checkpoint completes a lap', () => {
  const race = makeRace(track, 3);
  const r = racer(L * 0.6);
  r.maxS = L * 0.6;
  // Drive the last stretch and wrap past the line.
  updateRaceProgress(race, r, L * 0.98);
  updateRaceProgress(race, r, 12);
  assert.equal(r.lap, 1);
  assert.equal(r.total, L + 12);
});

test('crossing the line without the checkpoint does NOT count a lap', () => {
  const race = makeRace(track, 3);
  const r = racer(40);
  r.maxS = 40; // never reached halfway
  updateRaceProgress(race, r, L - 5); // jumped backwards across the line
  assert.equal(r.lap, 0);
});

test('positions rank by total progress, finished cars first by time', () => {
  const race = makeRace(track, 3);
  const a = racer(900, 1);
  const b = racer(300, 1);
  const c = racer(100, 2);
  const d = racer(50, 0);
  d.finished = true;
  d.finishTime = 95;
  const order = racePositions(race, [a, b, c, d]).map((r) => r);
  assert.deepEqual(order, [d, c, a, b]);
});

test('first line crossing from the grid arms counting instead of a lap', () => {
  const race = makeRace(track, 3);
  const r = { s: L - 40, lap: 0, total: 0, finished: false, finishTime: null, maxS: 0, armed: false };
  updateRaceProgress(race, r, L - 5);
  updateRaceProgress(race, r, 10);
  assert.equal(r.armed, true);
  assert.equal(r.lap, 0);
  updateRaceProgress(race, r, L * 0.6);
  updateRaceProgress(race, r, L - 5);
  updateRaceProgress(race, r, 8);
  assert.equal(r.lap, 1);
});

test('finishing the last lap marks the racer finished with a time', () => {
  const race = makeRace(track, 3);
  const r = racer(L * 0.7, 2);
  r.maxS = L * 0.7;
  race.time = 88.5;
  updateRaceProgress(race, r, L * 0.99);
  updateRaceProgress(race, r, 8);
  assert.equal(r.lap, 3);
  assert.equal(r.finished, true);
  assert.equal(r.finishTime, 88.5);
});

test('wrong-way flag fires when progress falls well behind the best point', () => {
  const race = makeRace(track, 3);
  const r = racer(600);
  r.maxS = 600;
  updateRaceProgress(race, r, 420);
  assert.equal(r.wrongWay, true);
  updateRaceProgress(race, r, 610);
  assert.equal(r.wrongWay, false);
});

test('lap display is 1-based and capped at the race total', () => {
  const race = makeRace(track, 3);
  assert.equal(race.lapLabel(0), 'LAP 1/3');
  assert.equal(race.lapLabel(2), 'LAP 3/3');
  assert.equal(race.lapLabel(3), 'LAP 3/3');
});
