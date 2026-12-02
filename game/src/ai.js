// Rival drivers: each AI steers at a point ahead on the racing line,
// brakes for the corner after that point, and rubber-bands a little so
// the field stays close for the whole race instead of spreading out.
export function makeAiDriver(car, skill = 0.92) {
  return { car, skill, steer: 0 };
}

// Racing line: stay near the centre, cutting a little toward the inside
// of the next corner.
function lineOffset(track, s, ahead) {
  const c = track.curvatureAt(s + ahead);
  const off = Math.max(-1, Math.min(1, -c * 900));
  return off * track.width * 0.22;
}

export function driveAi(driver, track, cars, player, dt) {
  const car = driver.car;
  const look = 26 + Math.abs(car.speed) * 0.55;
  const targetS = car.s + look;
  const target = track.pointAt(targetS);
  const off = lineOffset(track, car.s, look);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * off;
  const ty = target.y + ny * off;

  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  driver.steer = steer;

  // Corner speed: slow for the bend ahead, faster on the straights.
  const ahead = track.curvatureAt(car.s + 55 + Math.abs(car.speed) * 0.7);
  const cornerSpeed = 34 + Math.max(0, 1 - Math.abs(ahead) * 55) * 62;
  let wantSpeed = cornerSpeed * driver.skill;

  // Rubber-band: a rival far behind the player gets a nudge, one far
  // ahead gets held back, so the pack never spreads out.
  if (player && !player.finished) {
    const gap = player.total - car.total;
    if (gap > 260) wantSpeed *= 1.1;
    else if (gap < -260) wantSpeed *= 0.94;
  }
  wantSpeed = Math.min(wantSpeed, car.stats.topSpeed * driver.skill + 4);

  const throttle = car.speed < wantSpeed ? 1 : 0;
  const brake = car.speed > wantSpeed + 6 ? 1 : 0;

  // Nudge away from the car directly ahead to avoid piling into it.
  let avoid = 0;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    const aheadDot = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    if (d < 46 && aheadDot > 0) {
      const side = (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle)) > 0 ? -1 : 1;
      avoid += side * (1 - d / 46) * 0.7;
    }
  }

  return {
    throttle,
    brake,
    steer: Math.max(-1, Math.min(1, steer + avoid)),
  };
}
