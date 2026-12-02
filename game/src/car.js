// Arcade car physics: one car, one job. Speed is forward metres per
// second; steering bites harder at low speed, drift builds when the wheel
// is hard over at speed, and grass scrubs speed hard.
export const CAR_STATS = {
  // Balanced all-rounder.
  ember: { topSpeed: 92, accel: 46, brake: 110, grip: 1.0, turn: 2.6, reverseSpeed: 22, color: '#ff5a3c' },
  // Quickest in a straight line, laziest in the corners.
  comet: { topSpeed: 101, accel: 42, brake: 100, grip: 0.82, turn: 2.25, reverseSpeed: 20, color: '#2fb7ff' },
  // Slowest top end, sticks to the road like glue.
  boulder: { topSpeed: 86, accel: 52, brake: 120, grip: 1.22, turn: 2.9, reverseSpeed: 24, color: '#ffc233' },
  // Middle of the road, forgiving.
  wren: { topSpeed: 90, accel: 48, brake: 112, grip: 1.08, turn: 2.7, reverseSpeed: 22, color: '#7dff6a' },
};

export function makeCar(kind, name = '') {
  const stats = CAR_STATS[kind] || CAR_STATS.ember;
  return {
    kind,
    name,
    stats,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    drift: 0,
    offTrack: false,
    boost: 0, // seconds of boost left
    // Race bookkeeping, filled in by race.js.
    s: 0,
    lap: 0,
    total: 0,
    maxS: 0,
    armed: false,
    finished: false,
    finishTime: null,
    wrongWay: false,
    lastLapTime: null,
    bestLapTime: null,
    lapStart: 0,
    spin: 0,
  };
}

// input: { throttle: 0..1, brake: 0..1, steer: -1..1 }
export function stepCar(car, input, dt) {
  const st = car.stats;
  const throttle = Math.max(0, Math.min(1, input.throttle || 0));
  const brake = Math.max(0, Math.min(1, input.brake || 0));
  const steer = Math.max(-1, Math.min(1, input.steer || 0));

  const top = car.offTrack ? st.topSpeed * 0.45 : st.topSpeed;
  const boostTop = car.boost > 0 ? top + 26 : top;
  if (car.boost > 0) car.boost = Math.max(0, car.boost - dt);

  if (throttle > 0 && car.speed < boostTop) {
    car.speed += st.accel * throttle * dt * (car.boost > 0 ? 1.5 : 1);
    if (car.speed > boostTop) car.speed = boostTop;
  }
  if (brake > 0) {
    if (car.speed > 0.5) {
      car.speed -= st.brake * brake * dt;
      if (car.speed < 0) car.speed = 0;
    } else {
      car.speed -= st.accel * 0.55 * brake * dt;
      if (car.speed < -st.reverseSpeed) car.speed = -st.reverseSpeed;
    }
  }
  // Rolling drag, heavier on the grass.
  const drag = car.offTrack ? 0.55 : 0.12;
  car.speed -= car.speed * drag * dt;
  if (Math.abs(car.speed) < 0.05 && throttle === 0) car.speed = 0;

  // Steering: full lock only at low speed; at a standstill the car pivots not at all.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 26);
  const turnRate = steer * st.turn * speedFactor * (car.speed < 0 ? -1 : 1);
  car.angle += turnRate * dt;

  // Drift: hard steering at speed slides the tail out, scrubs speed and
  // leaves marks. Grip resists it; a drift only holds while steering.
  const wantDrift = Math.abs(steer) > 0.85 && Math.abs(car.speed) > 55;
  const targetDrift = wantDrift ? Math.min(1, (Math.abs(car.speed) - 55) / 30) : 0;
  car.drift += (targetDrift - car.drift) * Math.min(1, dt * (wantDrift ? 5 : 2.5));
  if (car.drift > 0.05) {
    car.speed -= car.drift * 9 * dt;
    car.angle += steer * car.drift * 0.55 * dt * (car.speed < 0 ? -1 : 1);
  }

  // Spin recovery after a wall hit: the car wobbles and loses drive.
  if (car.spin > 0) {
    car.spin = Math.max(0, car.spin - dt);
    car.angle += 5.5 * dt * (car.spin > 0.3 ? 1 : -1);
  }

  const driftAngle = car.angle + steer * car.drift * 0.35;
  car.x += Math.cos(driftAngle) * car.speed * dt;
  car.y += Math.sin(driftAngle) * car.speed * dt;
}
