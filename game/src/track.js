// Emberline Circuit: a closed loop of centreline points sampled from a
// Catmull-Rom spline through hand-placed control points. Every distance in
// the game is measured in metres along this loop, so laps, AI waypoints and
// the minimap all share one notion of "where on the track".
import { makeRng, range } from './random.js';

export const TRACK_WIDTH = 110;

// Control points of the circuit, in world metres. The shape is a fast
// outer loop with a chicane on the top straight and a wide hairpin at the
// far end — recognisable from a single screenshot, with every section
// kept well clear of the others so the asphalt never folds over itself.
export const EMBERLINE_POINTS = [
  [650, 1280], [1150, 1260], [1420, 1140], [1500, 900],
  [1450, 660], [1260, 520], [950, 460], [700, 540], [500, 470],
  [320, 580], [180, 820], [150, 1060], [200, 1240],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(controlPoints, width = TRACK_WIDTH) {
  const n = controlPoints.length;
  const raw = [];
  const perSegment = 26;
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  // Cumulative arc length, then resample to even 2 m spacing.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const samples = [];
  let j = 0;
  for (let d = 0; d < total; d += 2) {
    while (j < raw.length - 1 && cum[j + 1] < d) j++;
    const segLen = cum[j + 1] - cum[j] || 1;
    const t = (d - cum[j]) / segLen;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const count = samples.length;
  const length = count * 2;

  function wrap(s) {
    let v = s % length;
    if (v < 0) v += length;
    return v;
  }

  function pointAt(s) {
    const w = wrap(s);
    const idx = Math.floor(w / 2) % count;
    const frac = (w - idx * 2) / 2;
    const a = samples[idx];
    const b = samples[(idx + 1) % count];
    const x = a[0] + (b[0] - a[0]) * frac;
    const y = a[1] + (b[1] - a[1]) * frac;
    const c = samples[(idx + 2) % count];
    const angle = Math.atan2(c[1] - a[1], c[0] - a[0]);
    return { x, y, angle };
  }

  function nearestProgress(x, y, hint = 0) {
    // Search a window around the hint first (cheap, exact for cars that
    // move a little per frame), then fall back to a full scan.
    let best = -1;
    let bestD = Infinity;
    const window = 120; // samples = 240 m each side
    const start = Math.floor(wrap(hint) / 2);
    for (let k = -window; k <= window; k++) {
      const idx = (start + k + count) % count;
      const p = samples[idx];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) {
        bestD = d;
        best = idx;
      }
    }
    if (bestD > 120 * 120) {
      for (let idx = 0; idx < count; idx++) {
        const p = samples[idx];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
    }
    return best * 2;
  }

  function lateral(x, y, hint = 0) {
    const s = nearestProgress(x, y, hint);
    const p = pointAt(s);
    const dx = x - p.x;
    const dy = y - p.y;
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    return dx * nx + dy * ny;
  }

  function curvatureAt(s) {
    const a = pointAt(s - 12).angle;
    const b = pointAt(s + 12).angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff / 24;
  }

  function startPose() {
    const p = pointAt(0);
    return { x: p.x, y: p.y, angle: p.angle };
  }

  // Deterministic scenery: trees, tyre stacks and grandstands placed
  // off the asphalt, identical for a given seed.
  function scenery(seed = 7) {
    const rng = makeRng(seed);
    const items = [];
    for (let i = 0; i < 260; i++) {
      const s = rng() * length;
      const side = rng() < 0.5 ? -1 : 1;
      const off = side * (width / 2 + range(rng, 45, 320));
      const p = pointAt(s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      items.push({
        kind: rng() < 0.72 ? 'tree' : 'rock',
        x: p.x + nx * off,
        y: p.y + ny * off,
        r: range(rng, 9, 22),
      });
    }
    for (let i = 0; i < 26; i++) {
      const s = rng() * length;
      const side = rng() < 0.5 ? -1 : 1;
      const off = side * (width / 2 + range(rng, 14, 26));
      const p = pointAt(s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      items.push({ kind: 'tyres', x: p.x + nx * off, y: p.y + ny * off, r: 12 });
    }
    // Grandstands along the main straight and the back straight.
    for (const [s, side] of [[140, -1], [length * 0.52, 1]]) {
      const p = pointAt(s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      items.push({
        kind: 'stand',
        x: p.x + nx * side * (width / 2 + 70),
        y: p.y + ny * side * (width / 2 + 70),
        angle: p.angle,
      });
    }
    return items;
  }

  // Boost pads: short glowing strips on the straights that pay a speed
  // bonus to whoever crosses them.
  function boostPads() {
    return [220, length * 0.42, length * 0.86].map((s) => {
      const p = pointAt(s);
      return { s, x: p.x, y: p.y, angle: p.angle };
    });
  }

  return {
    length,
    width,
    samples,
    pointAt,
    nearestProgress,
    lateral,
    curvatureAt,
    startPose,
    scenery,
    boostPads,
  };
}
