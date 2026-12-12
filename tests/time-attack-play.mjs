// Measure real connected time across tab overlap, closing every tab and a reload.
// Run in a fresh browser profile against either the local or the public game.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { readWorld } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4399/?ws=ws://127.0.0.1:8795/ws');
const output = process.argv[3] || '/tmp/sigoku00-time-attack';
const room = 'clock-' + crypto.randomUUID().slice(0, 10);
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1313, height: 638 }, locale: 'ko-KR' });
const checks = [], errors = [];
const ready = (p) => p.waitForFunction(() => window.islandSnapshot?.().transport === 'worker');
const seconds = (text) => {
  const [m, s] = text.split(':').map(Number);
  return 60 * m + s;
};

async function open(suffix) {
  url.searchParams.set('room', room + suffix);
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); });
  await p.goto(url.href, { waitUntil: 'domcontentloaded' });
  await ready(p);
  return p;
}

async function check(p, label, expected) {
  const { hp, hpMax, timeLeft, gameOver, merit } = await readWorld(p);
  const row = { label, hp, timeLeft, merit };
  checks.push(row);
  console.log(label, hp, timeLeft, merit);
  assert.equal(hp, expected);
  assert.equal(hpMax, 120);
  assert.equal(gameOver, false);
  assert.equal(Math.ceil(seconds(timeLeft) / 60), hp);
  assert.equal(Number(await p.locator('#hp-value').innerText()), hp);
  assert.equal(await p.locator('#hp-meter').evaluate((m) => m.max), 120);
  await p.screenshot({ path: join(output, label + '.png') });
  return seconds(timeLeft);
}

try {
  await mkdir(output, { recursive: true });
  const a = await open('-a');
  await check(a, 'initial', 60);
  const bar = await a.locator('.hp-well').boundingBox();
  const fill = await a.locator('.hp-fill').boundingBox();
  assert.ok(Math.abs(bar.x + bar.width / 2 - a.viewportSize().width / 2) < 1);
  assert.ok(Math.abs(fill.height / (bar.height - 4) - 0.5) < 0.01);
  assert.ok(bar.height > bar.width * 3);
  await a.waitForFunction(() => window.islandSnapshot().timeLeft === '59:51');
  const b = await open('-b');
  await wait(6500);
  await a.close();
  const before = await check(b, 'before-close', 60);
  assert.ok(before >= 3575 && before < 3591, 'two simultaneous tabs must use one clock');
  await b.close();
  await wait(65000);
  const c = await open('-c');
  const after = await check(c, 'resumed', 60);
  assert.ok(Math.abs(before - after) <= 3, 'offline interval must not count');
  await c.keyboard.press('m');
  await c.locator('#sheet[open]').waitFor();
  await c.waitForFunction(() => window.islandSnapshot().hp === 59, null, { timeout: 62000 });
  assert.match(await c.locator('#journal-hp').textContent(), /^59 \/ 120/);
  await c.keyboard.press('Escape');
  await check(c, 'one-minute', 59);
  await c.reload({ waitUntil: 'domcontentloaded' });
  await ready(c);
  await check(c, 'reloaded', 59);
  const d = await open('-d');
  await check(d, 'other-room', 59);
  await c.keyboard.press('f');
  await c.locator('#med-free').click();
  await c.waitForFunction(() => window.islandSnapshot().hp === 60);
  await check(c, 'healed', 60);
  assert.equal((await readWorld(c)).merit, 5);
  await c.keyboard.press('Escape');
  await d.waitForFunction(() => {
    const s = window.islandSnapshot();
    return s.hp === 60 && s.merit === 5 && s.aura === 1;
  }, null, { timeout: 35000 });
  await check(d, 'other-room-synced', 60);
  assert.equal(await d.locator('#hp-delta').textContent(), '');
  assert.equal(await d.locator('#merit-delta').textContent(), '');
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ checks, errors }, null, 2));
} finally {
  await browser.close();
}
