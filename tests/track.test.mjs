// Tests for the Emberline Circuit track geometry.
// The track is a closed Catmull-Rom loop; cars measure progress in metres
// along its centreline, so lap logic and AI waypoints all rest on this.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, EMBERLINE_POINTS, TRACK_WIDTH } from '../game/src/track.js';

const track = buildTrack(EMBERLINE_POINTS, TRACK_WIDTH);

test('track has a positive total length and many samples', () => {
  assert.ok(track.length > 2000, `length ${track.length}`);
  assert.ok(track.samples.length >= 400);
});

test('pointAt wraps: start equals end of the loop', () => {
  const a = track.pointAt(0);
  const b = track.pointAt(track.length);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.01);
});

test('pointAt is continuous: neighbouring samples are close', () => {
  for (let s = 0; s < track.length; s += 37) {
    const a = track.pointAt(s);
    const b = track.pointAt(s + 1);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 4, `jump at ${s}`);
  }
});

test('nearestProgress round-trips a point on the centreline', () => {
  for (const s of [0, 250, 900, 1500, 2300, track.length - 5]) {
    const p = track.pointAt(s);
    const got = track.nearestProgress(p.x, p.y, s);
    const err = Math.min(Math.abs(got - s), track.length - Math.abs(got - s));
    assert.ok(err < 6, `s=${s} got=${got}`);
  }
});

test('lateral offset reports on-track inside the asphalt, off-track outside', () => {
  const p = track.pointAt(500);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const inside = track.lateral(p.x + nx * (TRACK_WIDTH / 2 - 10), p.y + ny * (TRACK_WIDTH / 2 - 10), 500);
  assert.ok(Math.abs(inside) < TRACK_WIDTH / 2);
  const outside = track.lateral(p.x + nx * (TRACK_WIDTH / 2 + 40), p.y + ny * (TRACK_WIDTH / 2 + 40), 500);
  assert.ok(Math.abs(outside) > TRACK_WIDTH / 2);
});

test('curvature ahead is finite everywhere (no kinks)', () => {
  for (let s = 0; s < track.length; s += 50) {
    const c = track.curvatureAt(s);
    assert.ok(Number.isFinite(c) && Math.abs(c) < 0.05, `curvature ${c} at ${s}`);
  }
});

test('start/finish line sits on the centreline with a heading', () => {
  const start = track.startPose();
  const p = track.pointAt(0);
  assert.ok(Math.hypot(start.x - p.x, start.y - p.y) < 1);
  assert.ok(Number.isFinite(start.angle));
});
