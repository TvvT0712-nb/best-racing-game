// Tests for the car physics: acceleration, braking, steering, drift and
// off-track grip, all in plain numbers with no DOM involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCar, stepCar, CAR_STATS } from '../game/src/car.js';

function drive(car, input, seconds, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepCar(car, input, dt);
  return car;
}

test('a car at rest accelerates when the throttle is held', () => {
  const car = makeCar('ember');
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 1);
  assert.ok(car.speed > 40, `speed ${car.speed}`);
});

test('top speed is capped by the car stats', () => {
  const car = makeCar('ember');
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 12);
  assert.ok(car.speed <= CAR_STATS.ember.topSpeed + 0.01);
  assert.ok(car.speed > CAR_STATS.ember.topSpeed * 0.95);
});

test('braking from speed slows the car, then reverses slowly', () => {
  const car = makeCar('ember');
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 3);
  const fast = car.speed;
  drive(car, { throttle: 0, brake: 1, steer: 0 }, 1);
  assert.ok(car.speed < fast * 0.6, `speed ${car.speed} vs ${fast}`);
  drive(car, { throttle: 0, brake: 1, steer: 0 }, 3);
  assert.ok(car.speed < 0 && car.speed >= -CAR_STATS.ember.reverseSpeed - 0.01);
});

test('steering does nothing at a standstill and turns the car at speed', () => {
  const parked = makeCar('ember');
  stepCar(parked, { throttle: 0, brake: 0, steer: 1 }, 1 / 60);
  assert.equal(parked.angle, 0);
  const moving = makeCar('ember');
  drive(moving, { throttle: 1, brake: 0, steer: 0 }, 2);
  const before = moving.angle;
  drive(moving, { throttle: 1, brake: 0, steer: 1 }, 0.5);
  assert.ok(Math.abs(moving.angle - before) > 0.2, `turned ${moving.angle - before}`);
});

test('hard steering at speed builds drift and scrubs speed', () => {
  const car = makeCar('ember');
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 3);
  const speedBefore = car.speed;
  drive(car, { throttle: 1, brake: 0, steer: 1 }, 1.2);
  assert.ok(car.drift > 0.2, `drift ${car.drift}`);
  assert.ok(car.speed < speedBefore, `speed ${car.speed} vs ${speedBefore}`);
});

test('off-track driving caps speed well below on-track top speed', () => {
  const car = makeCar('ember');
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 8);
  const onTrack = car.speed;
  car.offTrack = true;
  drive(car, { throttle: 1, brake: 0, steer: 0 }, 4);
  assert.ok(car.speed < onTrack * 0.55, `off-track ${car.speed} vs ${onTrack}`);
});

test('different cars have different stats: comet is faster, boulder grips more', () => {
  assert.ok(CAR_STATS.comet.topSpeed > CAR_STATS.ember.topSpeed);
  assert.ok(CAR_STATS.boulder.grip > CAR_STATS.comet.grip);
  const a = makeCar('comet');
  const b = makeCar('boulder');
  drive(a, { throttle: 1, brake: 0, steer: 0 }, 6);
  drive(b, { throttle: 1, brake: 0, steer: 0 }, 6);
  assert.ok(a.speed > b.speed);
});
