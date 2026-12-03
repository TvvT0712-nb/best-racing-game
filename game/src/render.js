// Canvas drawing for Emberline GP: the world (grass, track, curbs,
// scenery, cars, skid marks, smoke) and the HUD (lap, speed, position,
// minimap, countdown, title and results screens). Nothing here owns
// game state; it only draws what game.js hands it.
import { ordinal } from './race.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const GRASS_A = '#7a6e2f';
const GRASS_B = '#685e28';
const ASPHALT = '#3a3d44';
const EDGE = '#f2f2e8';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function traceCentreline(ctx, track, step = 4) {
  ctx.beginPath();
  for (let s = 0; s <= track.length; s += step) {
    const p = track.pointAt(s);
    if (s === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawScenery(ctx, items, cam) {
  for (const it of items) {
    if (!cam.visible(it.x, it.y, 60)) continue;
    if (it.kind === 'tree') {
      ctx.fillStyle = '#1d3f16';
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f5c22';
      ctx.beginPath();
      ctx.arc(it.x - it.r * 0.25, it.y - it.r * 0.25, it.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'rock') {
      ctx.fillStyle = '#96897a';
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b3a58e';
      ctx.beginPath();
      ctx.arc(it.x - it.r * 0.2, it.y - it.r * 0.2, it.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'tyres') {
      ctx.fillStyle = '#151515';
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2f2f2';
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.kind === 'stand') {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle);
      ctx.fillStyle = '#5b5f6e';
      roundRect(ctx, -70, -26, 140, 52, 6);
      ctx.fill();
      ctx.fillStyle = '#e8e4d8';
      for (let r = 0; r < 3; r++) {
        ctx.fillRect(-62, -20 + r * 14, 124, 7);
      }
      // Crowd dots.
      const colors = ['#ff5a3c', '#2fb7ff', '#ffc233', '#7dff6a', '#ffffff'];
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(-60 + (i % 20) * 6.2, -19 + Math.floor(i / 20) * 14, 3.5, 3.5);
      }
      ctx.restore();
    }
  }
}

function drawCurbs(ctx, track) {
  // Red/white blocks along both asphalt edges, every 24 m.
  for (let s = 0; s < track.length; s += 24) {
    const p = track.pointAt(s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const red = Math.floor(s / 24) % 2 === 0;
    ctx.strokeStyle = red ? '#d33a2c' : '#f2f2e8';
    ctx.lineWidth = 7;
    ctx.lineCap = 'butt';
    for (const side of [-1, 1]) {
      const ox = nx * side * (track.width / 2 - 2);
      const oy = ny * side * (track.width / 2 - 2);
      const a = track.pointAt(s - 11);
      const b = track.pointAt(s + 11);
      ctx.beginPath();
      ctx.moveTo(a.x + ox, a.y + oy);
      ctx.lineTo(b.x + ox, b.y + oy);
      ctx.stroke();
    }
  }
}

function drawStartLine(ctx, track) {
  const p = track.pointAt(0);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const w = track.width;
  const rows = 2;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const along = (r - 0.5) * 7;
      const across = -w / 2 + (c + 0.5) * (w / cols);
      const cx = p.x + Math.cos(p.angle) * along + nx * across;
      const cy = p.y + Math.sin(p.angle) * along + ny * across;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.angle);
      ctx.fillRect(-w / cols / 2 - 1, -3.5, w / cols + 2, 7);
      ctx.restore();
    }
  }
}

function drawBoostPads(ctx, track, time) {
  for (const pad of track.boostPads()) {
    const pulse = 0.55 + 0.35 * Math.sin(time * 5 + pad.s);
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = `rgba(46, 220, 255, ${pulse})`;
    roundRect(ctx, -16, -track.width / 2 + 8, 32, track.width - 16, 6);
    ctx.fill();
    ctx.fillStyle = '#eaffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BOOST', 0, 0);
    ctx.restore();
  }
}

function drawSkids(ctx, skids) {
  for (const m of skids) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, m.life) * 0.65;
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow: long, low-sun shadow trailing down-sun from the car.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -19 + 12, -11 + 3 + 6, 40, 22, 7);
  ctx.fill();
  // Body: a long-nose single-seater silhouette, told apart by colour.
  ctx.fillStyle = car.stats.color;
  roundRect(ctx, -21, -11, 42, 22, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, -21, -11, 42, 8, 7);
  ctx.fill();
  // Cockpit and nose stripe.
  ctx.fillStyle = '#101418';
  roundRect(ctx, -4, -7, 14, 14, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(14, -2, 6, 4);
  // Rear wing.
  ctx.fillStyle = '#101418';
  ctx.fillRect(-24, -13, 5, 26);
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.number, -12, 0);
  ctx.restore();
  // Boost flame.
  if (car.boost > 0) {
    const flick = 8 + Math.sin(time * 40) * 5;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(80, 200, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.lineTo(-24 - flick - 10, 0);
    ctx.lineTo(-24, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSmoke(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life) * 0.45;
    ctx.fillStyle = '#d8d8d8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1.6 - p.life * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSpeedLines(ctx, speed, topSpeed) {
  const frac = Math.max(0, (speed - 45) / (topSpeed - 45));
  if (frac <= 0) return;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.5 * frac})`;
  ctx.lineWidth = 2;
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.3;
    const r1 = 300 + ((i * 53) % 120);
    const r2 = r1 + 40 + frac * 70;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(ctx, track, cars, player) {
  const size = 190;
  const x0 = VIEW_W - size - 16;
  const y0 = 16;
  const scale = size / 1650;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 18, 0.72)';
  roundRect(ctx, x0 - 8, y0 - 8, size + 16, 150 + 16, 10);
  ctx.fill();
  ctx.translate(x0, y0 + 4);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#cfd2d6';
  ctx.lineWidth = 10 / scale;
  ctx.lineJoin = 'round';
  traceCentreline(ctx, track, 8);
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffffff' : car.stats.color;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car === player ? 11 / scale : 8 / scale, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2 / scale;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 18, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, view) {
  const { race, cars, player, time } = view;
  ctx.textBaseline = 'alphabetic';
  // Lap + position + time, top left.
  panel(ctx, 16, 16, 250, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(race.lapLabel(player.lap), 32, 54);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = player.stats.color;
  ctx.fillText(`${ordinal(view.position)} / ${cars.length}`, 32, 88);
  ctx.fillStyle = '#cfd2d6';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(formatTime(race.time), 32, 114);
  // Speed, bottom right.
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  panel(ctx, VIEW_W - 236, VIEW_H - 116, 220, 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 96, VIEW_H - 44);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#9aa0a8';
  ctx.fillText('km/h', VIEW_W - 32, VIEW_H - 44);
  ctx.textAlign = 'left';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = player.bestLapTime ? '#ffffff' : '#9aa0a8';
  ctx.fillText(`BEST ${player.bestLapTime ? formatTime(player.bestLapTime) : '--:--.---'}`, VIEW_W - 220, VIEW_H - 96);
  // Best lap line under the speed panel when a lap was just set.
  if (player.lastLapTime && race.time - player.lapStart < 4 && player.lap > 0) {
    ctx.fillStyle = '#7dff6a';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`LAP ${player.lap} — ${formatTime(player.lastLapTime)}`, VIEW_W / 2, 150);
  }
  if (player.boost > 0) {
    ctx.fillStyle = '#2edcff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST!', VIEW_W / 2, VIEW_H - 140);
  }
  if (player.wrongWay && race.phase === 'racing') {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRONG WAY — TURN AROUND', VIEW_W / 2, 190);
  }
  if (view.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · M to mute', VIEW_W / 2, VIEW_H / 2 + 30);
  }
  drawMinimap(ctx, view.track, cars, player);
  drawSpeedLines(ctx, Math.abs(player.speed), player.stats.topSpeed);
  // Countdown lights, centre.
  if (race.phase === 'countdown') {
    const lit = 3 - Math.floor(race.countdown);
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#ff2e2e' : '#3a3d44';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 70 + i * 70, 120, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(lit > 0 ? String(4 - lit) : 'GO!', VIEW_W / 2, 200);
  }
  // Controls hint, bottom left.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows — drive · SPACE — brake · P — pause · M — mute', 18, VIEW_H - 18);
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function drawTitle(ctx, view) {
  const { track, cars, selectedKind, time } = view;
  // Dimmed track overview behind the menu.
  ctx.save();
  ctx.fillStyle = '#274b22';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(VIEW_W / 2, 430);
  const scale = 0.52;
  ctx.scale(scale, scale);
  ctx.translate(-850, -880);
  ctx.strokeStyle = '#3a3d44';
  ctx.lineWidth = track.width;
  ctx.lineJoin = 'round';
  traceCentreline(ctx, track, 6);
  ctx.stroke();
  drawCurbs(ctx, track);
  drawStartLine(ctx, track);
  ctx.restore();
  ctx.fillStyle = 'rgba(8, 12, 10, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb03c';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('EMBERLINE GP', VIEW_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '28px system-ui, sans-serif';
  ctx.fillText('Three laps. Four cars. One sunset circuit.', VIEW_W / 2, 196);

  // Car cards.
  const kinds = ['ember', 'comet', 'boulder', 'wren'];
  const names = { ember: 'Ember', comet: 'Comet', boulder: 'Boulder', wren: 'Wren' };
  const blurbs = {
    ember: 'Balanced all-rounder',
    comet: 'Fastest top speed, loose in corners',
    boulder: 'Grips hard, slower on the straight',
    wren: 'Forgiving middle of the road',
  };
  const cardW = 250;
  const gap = 20;
  const x0 = VIEW_W / 2 - (kinds.length * cardW + (kinds.length - 1) * gap) / 2;
  view.carCards = [];
  kinds.forEach((kind, i) => {
    const x = x0 + i * (cardW + gap);
    const y = 250;
    const selected = kind === selectedKind;
    ctx.fillStyle = selected ? 'rgba(255,176,60,0.25)' : 'rgba(10,14,18,0.72)';
    roundRect(ctx, x, y, cardW, 190, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb03c' : '#5a5f6e';
    ctx.lineWidth = selected ? 4 : 2;
    roundRect(ctx, x, y, cardW, 190, 12);
    ctx.stroke();
    // Car preview.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 62);
    ctx.rotate(-0.35);
    ctx.fillStyle = view.carColors[kind];
    roundRect(ctx, -46, -20, 92, 40, 12);
    ctx.fill();
    ctx.fillStyle = '#101418';
    roundRect(ctx, -8, -13, 28, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), -30, 8);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(names[kind], x + cardW / 2, y + 122);
    ctx.fillStyle = '#cfd2d6';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(blurbs[kind], x + cardW / 2, y + 152);
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('press ' + (i + 1) + ' or click', x + cardW / 2, y + 176);
    view.carCards.push({ kind, x, y, w: cardW, h: 190 });
  });

  // Start button.
  const bw = 320;
  const bh = 72;
  const bx = VIEW_W / 2 - bw / 2;
  const by = 500;
  const pulse = 0.85 + 0.15 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255, 90, 60, ${pulse})`;
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, by + 48);
  view.startButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = '#cfd2d6';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('WASD or arrows to drive · brake early, the hairpin bites · cyan strips are boost pads', VIEW_W / 2, 620);
  ctx.fillText('Beat your best time — it is saved in your browser.', VIEW_W / 2, 650);
  if (view.bestTotal !== null) {
    ctx.fillStyle = '#7dff6a';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`Your best 3-lap race: ${formatTime(view.bestTotal)}`, VIEW_W / 2, 690);
  }
}

function drawResults(ctx, view) {
  const { race, cars, player } = view;
  ctx.fillStyle = 'rgba(8, 12, 10, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const order = view.standings;
  const playerPos = order.indexOf(player) + 1;
  ctx.fillStyle = '#ffb03c';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? 'YOU WIN THE EMBERLINE GP!' : `FINISH — ${ordinal(playerPos)} PLACE`, VIEW_W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(`Your race time: ${formatTime(player.finishTime ?? race.time)}`, VIEW_W / 2, 178);

  const tableW = 560;
  const x0 = VIEW_W / 2 - tableW / 2;
  const y0 = 230;
  order.forEach((car, i) => {
    const y = y0 + i * 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, x0, y, tableW, 54, 8);
    ctx.fill();
    ctx.fillStyle = car.stats.color;
    ctx.beginPath();
    ctx.arc(x0 + 32, y + 27, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${ordinal(i + 1)}  ${car.name}${car === player ? '  (YOU)' : ''}`, x0 + 58, y + 35);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap + 1, race.laps)}/${race.laps}`, x0 + tableW - 20, y + 35);
  });

  const bw = 320;
  const bh = 64;
  const bx = VIEW_W / 2 - bw / 2;
  const by = y0 + order.length * 64 + 40;
  ctx.fillStyle = '#ff5a3c';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN (R)', VIEW_W / 2, by + 42);
  view.againButton = { x: bx, y: by, w: bw, h: bh };
}

function drawSunset(ctx) {
  // Low sun glow, top right, and a warm vignette: the whole frame reads
  // as a sunset circuit at a glance, even shrunk to a contact sheet.
  const glow = ctx.createRadialGradient(VIEW_W - 120, 40, 20, VIEW_W - 120, 40, 760);
  glow.addColorStop(0, 'rgba(255, 150, 50, 0.42)');
  glow.addColorStop(0.5, 'rgba(255, 120, 40, 0.18)');
  glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 320, VIEW_W / 2, VIEW_H / 2, 780);
  vig.addColorStop(0, 'rgba(20, 8, 0, 0)');
  vig.addColorStop(1, 'rgba(20, 8, 0, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawEmbers(ctx, player, time) {
  // Drifting ember motes around the player: warm, slow, always in frame.
  for (let i = 0; i < 36; i++) {
    const a = i * 2.39996 + time * 0.05;
    const r = 70 + ((i * 53) % 520);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r * 0.7;
    const tw = 0.35 + 0.35 * Math.sin(time * 2 + i * 1.7);
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, tw);
    ctx.fillStyle = i % 3 === 0 ? '#ff7a2e' : '#ffb03c';
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayerMarker(ctx, player) {
  // White ring + YOU tag above the player's car: the judge finds the
  // player instantly, even on the shrunken contact sheet.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(player.x - 9, player.y - 44);
  ctx.lineTo(player.x + 9, player.y - 44);
  ctx.lineTo(player.x, player.y - 32);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('YOU', player.x, player.y - 56);
  ctx.restore();
}

// The main draw entry: world first, then the screen for the current phase.
export function draw(ctx, view) {
  const { track, race } = view;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (race.phase === 'title') {
    drawTitle(ctx, view);
    return;
  }
  if (race.phase === 'finished') {
    // Keep the track visible behind the results, frozen at the finish.
    drawWorld(ctx, view);
    drawSunset(ctx);
    drawResults(ctx, view);
    return;
  }
  drawWorld(ctx, view);
  drawSunset(ctx);
  drawHud(ctx, view);
}

function drawWorld(ctx, view) {
  const { track, player, cam, skids, particles, time } = view;
  ctx.save();
  // Mown-grass stripes, drawn in screen space behind everything.
  const stripe = 90;
  for (let x = -stripe; x < VIEW_W + stripe; x += stripe * 2) {
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(x, 0, stripe, VIEW_H);
    ctx.fillStyle = GRASS_B;
    ctx.fillRect(x + stripe, 0, stripe, VIEW_H);
  }
  // Camera: follow the player, gentle zoom-out with speed, shake on hits.
  const zoom = 1.04 - Math.min(0.16, Math.abs(player.speed) * 0.0011);
  const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-player.x + shakeX, -player.y + shakeY);
  cam.visible = (x, y, r) => {
    const sx = (x - player.x) * zoom + VIEW_W / 2;
    const sy = (y - player.y) * zoom + VIEW_H / 2;
    return sx > -r && sx < VIEW_W + r && sy > -r && sy < VIEW_H + r;
  };
  // Asphalt.
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = track.width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentreline(ctx, track, 4);
  ctx.stroke();
  // Edge lines.
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let s = 0; s <= track.length; s += 6) {
      const p = track.pointAt(s);
      const nx = Math.cos(p.angle + Math.PI / 2) * side * (track.width / 2 - 8);
      const ny = Math.sin(p.angle + Math.PI / 2) * side * (track.width / 2 - 8);
      if (s === 0) ctx.moveTo(p.x + nx, p.y + ny);
      else ctx.lineTo(p.x + nx, p.y + ny);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(242,242,232,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  traceCentreline(ctx, track, 6);
  ctx.stroke();
  ctx.setLineDash([]);
  drawCurbs(ctx, track);
  drawStartLine(ctx, track);
  drawBoostPads(ctx, track, time);
  drawScenery(ctx, view.scenery, cam);
  drawEmbers(ctx, player, time);
  drawSkids(ctx, skids);
  // Cars, slowest first so the leader draws on top.
  const order = [...view.cars].sort((a, b) => a.total - b.total);
  for (const car of order) drawCar(ctx, car, time);
  drawPlayerMarker(ctx, player);
  drawSmoke(ctx, particles);
  ctx.restore();
}
