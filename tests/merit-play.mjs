// Live input only. Every run uses a fresh named room and two independent Chrome processes.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4399/?ws=ws://127.0.0.1:8795/ws');
const output = process.argv[3] || '/tmp/windknot-merit';
const room = 'merit-' + crypto.randomUUID().slice(0, 12);
url.searchParams.set('room', room);
const browsers = [], errors = [], observations = [];
const wait = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000 });
const shot = (p, key) => p.screenshot({ path: join(output, key + '.png') });

async function open(touch) {
  const browser = await chromium.launch({ channel: 'chrome' });
  browsers.push(browser);
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const p = await browser.newPage({
    viewport, screen: viewport, deviceScaleFactor: 1, locale: 'ko-KR',
    isMobile: touch, hasTouch: touch,
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('requestfailed', (r) => {
    if (r.resourceType() === 'script') errors.push(r.failure()?.errorText + ' ' + r.url());
  });
  p.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await p.goto(url.href, { waitUntil: 'domcontentloaded' });
  await wait(p, () => window.islandSnapshot?.().transport === 'worker' && window.islandSnapshot().altarReady)
    .catch(async (error) => {
      const s = await readWorld(p).catch(() => null);
      console.error({ touch, transport: s?.transport, altarReady: s?.altarReady, errors });
      throw error;
    });
  const state = await readWorld(p);
  assert.equal(state.room, room);
  assert.equal(state.peers.filter((peer) => peer.bot).length, 5);
  const bounds = await p.locator('#merit').boundingBox();
  assert.ok(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2) < 1);
  assert.ok(bounds.y > 0 && bounds.y < 36);
  assert.ok(bounds.x + bounds.width <= (await p.locator('nav').boundingBox()).x);
  return p;
}

async function check(p, label, value, delta) {
  await wait(p, (expected) => window.islandSnapshot().merit === expected, value);
  const reading = await p.evaluate(() => ({
    meter: document.querySelector('#merit-meter').value,
    max: document.querySelector('#merit-meter').max,
    number: document.querySelector('#merit-value').textContent,
    delta: document.querySelector('#merit-delta').textContent,
    level: document.querySelector('#merit').style.getPropertyValue('--level'),
    notice: document.querySelector('#notice.show')?.textContent || '',
  }));
  assert.equal(reading.meter, value);
  assert.equal(reading.max, 100);
  assert.equal(reading.number, String(value));
  assert.equal(reading.delta, delta);
  assert.equal(reading.level, value + '%');
  observations.push({ label, ...reading });
  console.log(label, value, delta, reading.notice);
}

try {
  await mkdir(output, { recursive: true });
  const a = await open(false);
  const b = await open(true);
  for (const p of [a, b]) {
    await wait(p, () => window.islandSnapshot().peers.filter((peer) => !peer.bot).length === 1);
    await check(p, 'welcome', 80, '');
  }
  await Promise.all([shot(a, 'desktop'), shot(b, 'portrait')]);
  await a.keyboard.press('e');
  await Promise.all([check(a, 'hit', 70, '−10'), check(b, 'patience', 85, '+5')]);
  await a.waitForTimeout(320);
  await Promise.all([shot(a, 'loss'), shot(b, 'gain')]);
  assert.match(await a.locator('#notice').innerText(), /폭력/);
  assert.match(await b.locator('#notice').innerText(), /인내/);
  await a.keyboard.press('m');
  await a.locator('#sheet[open]').waitFor();
  assert.match(await a.locator('.journal-merit').innerText(), /70 \/ 100/);
  await b.keyboard.down('s');
  await wait(b, () => Math.cos(window.islandSnapshot().player.yaw) > 0.9);
  await b.keyboard.up('s');
  await b.locator('#punch').tap();
  await Promise.all([check(b, 'touch-hit', 75, '−10'), check(a, 'return', 75, '+5')]);
  assert.match(await a.locator('.journal-merit').innerText(), /75 \/ 100/);
  await a.locator('#sheet .close').click();
  await b.close();
  await wait(a, () => window.islandSnapshot().peers.every((peer) => peer.bot));
  await walkToZ(a, 28);
  await a.keyboard.press('j');
  await a.waitForTimeout(550);
  assert.equal((await readWorld(a)).events.at(-1).name, 'punch');
  await check(a, 'miss', 75, '');
  await walkToZ(a, 43.2);
  await a.keyboard.press('4');
  await wait(a, () => window.islandSnapshot().meditation?.stage === 'choose');
  await a.locator('#med-free').click();
  await check(a, 'completed breath', 80, '+5');
  await a.waitForTimeout(300);
  await shot(a, 'meditation');
  await a.keyboard.press('Escape');
  await a.keyboard.press('m');
  await a.locator('#sheet[open]').waitFor();
  assert.match(await a.locator('.journal-merit').innerText(), /80 \/ 100/);
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ room, observations, errors }, null, 2));
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
