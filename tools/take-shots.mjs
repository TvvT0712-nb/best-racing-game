// Playwright screenshot + smoke test for Emberline GP.
// Serves game/ via the local server, opens each ?shot=, checks for
// console errors, and saves JPEG screenshots to screenshots/.
// Run from the entry root:  node tools/take-shots.mjs
// (playwright-core is loaded from the shared node_modules of an earlier
// entry on this machine; the game itself ships no dependencies.)
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/arcade-game-entry/node_modules/playwright-core');

const exe = process.env.CHROME_PATH || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const port = process.env.PORT || 8081;
const shots = [
  { shot: 'start', file: '1-start.jpg' },
  { shot: 'play', file: '2-play.jpg' },
  { shot: 'end', file: '3-end.jpg' },
];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const errors = [];
for (const { shot, file } of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${shot} pageerror: ${e.message}`));
  await page.goto(`http://localhost:${port}/?shot=${shot}&seed=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const probe = await page.evaluate(() => {
    const g = window.__emberline;
    if (!g) return null;
    const s = g.state;
    return {
      screen: g.screen,
      lap: s.player.lap,
      position: s.cars.slice().sort((a, b) => b.total - a.total).indexOf(s.player) + 1,
      speed: Math.round(s.player.speed),
      cars: s.cars.map((c) => ({ name: c.name, lap: c.lap, total: Math.round(c.total), finished: c.finished })),
    };
  });
  console.log(shot, JSON.stringify(probe));
  if (!probe) throw new Error(`no __emberline handle on shot ${shot}`);
  await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality: 82 });
  await page.close();
}

// Extra: real play smoke test — title screen, click START, drive, brake.
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(`play pageerror: ${e.message}`));
await page.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const title = await page.evaluate(() => window.__emberline.screen);
console.log('title screen:', title);
await page.mouse.click(640, 536); // START RACE button
await page.waitForTimeout(8000); // countdown 3.2 s (headless rAF runs slow)
await page.keyboard.down('KeyW');
await page.waitForTimeout(2500);
await page.keyboard.down('KeyA');
await page.waitForTimeout(500);
await page.keyboard.up('KeyA');
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
await page.keyboard.up('KeyD');
await page.keyboard.press('Space'); // brake
await page.waitForTimeout(400);
await page.keyboard.up('KeyW');
const after = await page.evaluate(() => {
  const s = window.__emberline.state;
  return {
    screen: window.__emberline.screen,
    speed: Math.round(s.player.speed),
    s: Math.round(s.player.s),
    x: Math.round(s.player.x),
    y: Math.round(s.player.y),
    offTrack: s.player.offTrack,
    raceTime: Math.round(s.race.time * 10) / 10,
  };
});
console.log('after play:', JSON.stringify(after));
await browser.close();
console.log('console errors:', errors.length ? errors : 'none');
if (errors.length) process.exitCode = 1;
