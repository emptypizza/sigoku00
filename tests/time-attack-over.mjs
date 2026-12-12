// Run with the local Worker entry point tests/time-attack-fixture.mjs.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { readWorld } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4399/?ws=ws://127.0.0.1:8796/ws');
url.searchParams.set('room', 'expiry-' + crypto.randomUUID().slice(0, 10));
const output = process.argv[3] || '/tmp/sigoku00-gameover';
const errors = [], checks = [];
const wait = (p, fn) => p.waitForFunction(fn, null, { timeout: 28000 });
const shot = (p, name) => p.screenshot({ path: join(output, name + '.png') });
const browsers = [];

async function open(touch) {
  const browser = await chromium.launch({ channel: 'chrome' });
  browsers.push(browser);
  const viewport = touch ? { width: 390, height: 844 } : { width: 1313, height: 638 };
  const p = await browser.newPage({
    viewport, screen: viewport, locale: 'ko-KR', deviceScaleFactor: 1, isMobile: touch, hasTouch: touch,
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); });
  await p.goto(url.href, { waitUntil: 'domcontentloaded' });
  await wait(p, () => window.islandSnapshot?.().transport === 'worker');
  return p;
}

async function check(p, label, hp) {
  const s = await readWorld(p);
  checks.push({ label, hp: s.hp, time: s.timeLeft, merit: s.merit, seat: s.player.seat, over: s.gameOver });
  console.log(checks.at(-1));
  assert.equal(s.hp, hp);
  assert.equal(s.merit, -10);
  assert.equal(s.gameOver, hp === 0);
  assert.equal(await p.locator('#hp-meter').evaluate((m) => m.value), hp);
  if (hp === 0) {
    assert.equal(s.player.seat, null);
    assert.equal(s.timeLeft, '00:00');
    assert.equal(await p.locator('#over-time').textContent(), '61:00');
    assert.equal(await p.locator('#over-heals').textContent(), '+1');
    assert.equal(await p.locator('#over-merit').textContent(), '−10');
    assert.equal(await p.locator('#sheet').isVisible(), false);
    assert.ok(await p.locator('#game-over').isVisible());
    assert.equal(await p.locator('#emote-menu').isVisible(), false);
    assert.equal(await p.locator('.emote-bubble').count(), 0);
  }
}
let a, b;
try {
  await mkdir(output, { recursive: true });
  a = await open(false);
  await check(a, 'last minute', 1);
  await a.waitForTimeout(1200);
  await shot(a, 'critical');
  await a.keyboard.press('f');
  await wait(a, () => window.islandSnapshot().player.mode === 'sit');
  const seat = (await readWorld(a)).player.seat;
  await a.keyboard.press('m');
  await a.locator('#sheet[open]').waitFor();
  await a.waitForTimeout(4500);
  b = await open(true);
  await wait(b, () => window.islandSnapshot().peers.some((p) => !p.bot && p.mode === 'sit'));
  await wait(a, () => window.islandSnapshot().gameOver);
  await wait(b, () => window.islandSnapshot().peers.every((p) => p.bot));
  await b.locator('#action').tap();
  await wait(b, () => window.islandSnapshot().player.mode === 'sit');
  assert.equal((await readWorld(b)).player.seat, seat);
  await check(b, 'seat returned', 1);
  await a.waitForTimeout(600);
  await check(a, 'expired while seated with journal', 0);
  await shot(a, 'game-over');
  const before = (await readWorld(a)).player;
  for (const key of ['Escape', 'w', 'm', 'f', 'e', '1', 'c']) await a.keyboard.press(key);
  await a.waitForTimeout(400);
  assert.deepEqual((await readWorld(a)).player, before);
  await check(a, 'gameplay locked', 0);
  await a.reload({ waitUntil: 'domcontentloaded' });
  await wait(a, () => window.islandSnapshot?.().gameOver);
  await check(a, 'refresh cannot revive', 0);
  await a.locator('#hp-retry').click();
  await wait(a, () => window.islandSnapshot().hp === 60 && !window.islandSnapshot().gameOver);
  await check(a, 'keyboard retry', 60);
  await a.keyboard.press('c');
  await a.locator('#emote-menu').waitFor();
  await a.keyboard.press('Escape');
  await wait(a, () => window.islandSnapshot().aura === -1);
  assert.equal((await readWorld(a)).player.area, 'courtyard');
  await wait(b, () => window.islandSnapshot().gameOver);
  await b.waitForTimeout(650);
  await shot(b, 'touch-over');
  await check(b, 'touch expired', 0);
  await b.locator('#hp-retry').tap();
  await wait(b, () => window.islandSnapshot().hp === 60);
  await check(b, 'touch retry', 60);
  await b.locator('#action').tap();
  await wait(b, () => window.islandSnapshot().player.mode === 'sit');
  await b.locator('#med-free').tap();
  await wait(b, () => window.islandSnapshot().hp === 61);
  assert.equal((await readWorld(b)).merit, -5);
  await shot(b, 'touch-recovered');
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ checks, errors }, null, 2));
  console.log('expiration, seat release, input lock, reload, retry and recovery OK');
} catch (e) {
  console.error(errors.slice(-4));
  for (const p of [a, b]) if (p) await shot(p, p === a ? 'failure-a' : 'failure-b').catch(() => {});
  throw e;
} finally {
  await Promise.all(browsers.map((browser) => browser.close()));
}
