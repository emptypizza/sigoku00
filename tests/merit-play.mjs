// Live input only. Every run uses a fresh named room and two independent Chrome processes.
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4399/?ws=ws://127.0.0.1:8795/ws');
const output = process.argv[3] || '/tmp/windknot-merit';
let room = 'merit-' + crypto.randomUUID().slice(0, 12);
url.searchParams.set('room', room);
const profile = await mkdtemp(join(tmpdir(), 'sigoku00-test-'));
const browsers = [], errors = [], observations = [];
const wait = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000 });
const shot = (p, key) => p.screenshot({ path: join(output, key + '.png') });

async function open(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const browser = await chromium.launchPersistentContext(join(profile, touch ? 'mobile' : 'desktop'), {
    channel: 'chrome',
    viewport, screen: viewport, deviceScaleFactor: 1, locale: 'ko-KR',
    isMobile: touch, hasTouch: touch,
  });
  browsers.push(browser);
  const p = browser.pages()[0] || await browser.newPage();
  // Retain only a close hook to exercise real WebSocket reconnection without changing game state.
  await p.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.dropTestConnection = () => this.close();
      }
    };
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
    await check(p, 'first visit', 0, '');
  }
  await Promise.all([shot(a, 'desktop'), shot(b, 'portrait')]);
  await a.keyboard.press('e');
  await Promise.all([check(a, 'hit at floor', 0, ''), check(b, 'patience', 5, '+5')]);
  await wait(a, () => document.querySelector('#notice.show')?.textContent.includes('바닥'));
  await a.waitForTimeout(320);
  await Promise.all([shot(a, 'floor'), shot(b, 'gain')]);
  assert.match(await a.locator('#notice').innerText(), /바닥/);
  assert.match(await b.locator('#notice').innerText(), /인내/);
  await a.keyboard.press('m');
  await a.locator('#sheet[open]').waitFor();
  assert.match(await a.locator('.journal-merit').innerText(), /공덕 0 \/ 100/);
  await b.keyboard.down('s');
  await wait(b, () => Math.cos(window.islandSnapshot().player.yaw) > 0.9);
  await b.keyboard.up('s');
  await b.locator('#punch').tap();
  await Promise.all([check(b, 'touch-hit', 0, '−5'), check(a, 'return', 5, '+5')]);
  assert.match(await a.locator('.journal-merit').innerText(), /공덕 5 \/ 100/);
  await a.locator('#sheet .close').click();
  await b.context().close();
  await wait(a, () => window.islandSnapshot().peers.every((peer) => peer.bot));
  await walkToZ(a, 28);
  await a.keyboard.press('j');
  await a.waitForTimeout(550);
  assert.equal((await readWorld(a)).events.at(-1).name, 'punch');
  await check(a, 'miss', 5, '');
  await walkToZ(a, 43.2);
  await a.keyboard.press('4');
  await wait(a, () => window.islandSnapshot().meditation?.stage === 'choose');
  await a.locator('#med-free').click();
  await check(a, 'completed breath', 10, '+5');
  await a.waitForTimeout(300);
  await shot(a, 'meditation');
  await a.keyboard.press('Escape');
  await a.keyboard.press('m');
  await a.locator('#sheet[open]').waitFor();
  assert.match(await a.locator('.journal-merit').innerText(), /공덕 10 \/ 100/);
  const ready = (p) => wait(p, () => window.islandSnapshot?.().transport === 'worker');
  await a.reload({ waitUntil: 'domcontentloaded' });
  await ready(a);
  await check(a, 'reload', 10, '');
  await a.evaluate(() => window.dropTestConnection());
  await wait(a, () => window.islandSnapshot().transport === 'connecting');
  await ready(a);
  await check(a, 'automatic reconnect', 10, '');
  await a.context().close();
  room += '-new';
  url.searchParams.set('room', room);
  const returned = await open(false);
  await check(returned, 'browser restart in another room', 10, '');
  await shot(returned, 'restored');
  const mobile = await open(true);
  await check(mobile, 'mobile saved zero', 0, '');
  await wait(returned, () => window.islandSnapshot().peers.some((peer) => !peer.bot));
  await returned.keyboard.press('e');
  await Promise.all([check(returned, 'hit', 0, '−10'), check(mobile, 'patience', 5, '+5')]);
  await shot(returned, 'loss');
  await returned.reload({ waitUntil: 'domcontentloaded' });
  await ready(returned);
  await check(returned, 'reload depleted balance', 0, '');
  await mobile.reload({ waitUntil: 'domcontentloaded' });
  await ready(mobile);
  await check(mobile, 'mobile reload', 5, '');
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ room, observations, errors }, null, 2));
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
