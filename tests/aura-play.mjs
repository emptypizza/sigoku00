// Real browser inputs in a fresh room. Both clients observe each other's aura and seat.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4399/?ws=ws://127.0.0.1:8795/ws');
url.searchParams.set('room', 'aura-' + crypto.randomUUID().slice(0, 10));
const output = process.argv[3] || '/tmp/windknot-aura';
const browsers = [], errors = [], checks = [];
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 25000 });
const shot = (p, label) => p.screenshot({ path: join(output, label + '.png') });
const peer = (p, sign) => wait(p, (s) =>
  window.islandSnapshot().peers.some((v) => !v.bot && v.aura === s), sign);

async function open(touch) {
  const browser = await chromium.launch({ channel: 'chrome' });
  browsers.push(browser);
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const p = await browser.newPage({
    viewport, screen: viewport, locale: 'ko-KR', deviceScaleFactor: 1, isMobile: touch, hasTouch: touch,
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); });
  p.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await p.goto(url.href, { waitUntil: 'domcontentloaded' });
  await wait(p, () => window.islandSnapshot?.().transport === 'worker' && window.islandSnapshot().altarReady);
  const state = await readWorld(p);
  assert.equal(state.merit, 0);
  assert.equal(state.hp, 60);
  assert.equal(state.hpMax, 120);
  assert.equal(state.aura, 0);
  assert.equal(state.nearby, 'cushion');
  assert.equal(state.cushionCount, 42);
  await p.locator('#boot').waitFor({ state: 'hidden' });
  return p;
}

async function verify(p, other, value, expectedHP, label) {
  await wait(p, (v) => {
    const s = window.islandSnapshot();
    return s.merit === v && s.aura === Math.sign(v);
  }, value);
  await peer(other, Math.sign(value));
  const s = await readWorld(p);
  const remote = (await readWorld(other)).peers.find((v) => !v.bot);
  assert.ok(!('merit' in remote) && !('ledgerId' in remote) && !('round' in remote) && !('hp' in remote));
  assert.equal(s.hp, expectedHP);
  assert.equal(await p.locator('#hp-delta').textContent(), '+1 HP');
  const row = { label, value, hp: s.hp, clock: s.timeLeft, aura: s.aura, observed: remote.aura, seat: s.player.seat, cycles: s.player.cycles };
  checks.push(row);
  console.log(label, value, s.aura, remote.aura, s.player.seat);
}
let a, b;
try {
  await mkdir(output, { recursive: true });
  a = await open(false);
  await shot(a, 'courtyard');
  b = await open(true);
  await Promise.all([peer(a, 0), peer(b, 0)]);
  await a.keyboard.press('e');
  await verify(a, b, -10, 61, 'red');
  await verify(b, a, 5, 61, 'gold');
  await a.waitForTimeout(1150);
  await Promise.all([shot(a, 'red'), shot(b, 'gold')]);
  await a.keyboard.press('f');
  await wait(a, () => window.islandSnapshot().meditation?.stage === 'choose');
  const seat = (await readWorld(a)).player.seat;
  assert.ok(seat >= 2);
  await wait(b, (id) => window.islandSnapshot().peers.some((v) => !v.bot && v.seat === id && v.mode === 'sit'), seat);
  await b.locator('#action').tap();
  await b.locator('#notice.show').filter({ hasText: '방석' }).waitFor({ timeout: 4000 });
  assert.equal((await readWorld(b)).player.seat, null);
  await a.locator('#med-free').click();
  await a.waitForTimeout(1400);
  await Promise.all([shot(a, 'red-seated'), shot(b, 'occupied')]);
  await verify(a, b, -5, 62, 'breath one');
  await verify(a, b, 0, 63, 'aura off');
  await shot(a, 'neutral');
  await verify(a, b, 5, 64, 'breath three');
  const session = await readWorld(a);
  assert.equal(session.player.complete, false);
  assert.equal(session.player.stage, 0);
  assert.equal(session.meditation.stage, 'free');
  await shot(a, 'gold-seated');
  await a.keyboard.press('Escape');
  await wait(b, () => window.islandSnapshot().peers.some((v) => !v.bot && v.seat === null));
  await b.locator('#action').tap();
  await wait(b, () => window.islandSnapshot().meditation?.stage === 'choose');
  assert.equal((await readWorld(b)).player.seat, seat);
  await b.locator('#med-rhythm').tap();
  await wait(b, () => window.islandSnapshot().meditation?.style === 'rhythm');
  await b.waitForTimeout(1200);
  await shot(b, 'touch-rhythm');
  await b.locator('#med-stand').tap();
  await wait(b, () => window.islandSnapshot().player.seat === null);
  await b.close();
  await walkToZ(a, 29.7);
  await a.keyboard.press('f');
  await wait(a, () => window.islandSnapshot().player.mode === 'sit');
  assert.equal((await readWorld(a)).player.surfaceId, 'temple-steps');
  await a.waitForTimeout(1200);
  await shot(a, 'stairs');
  await a.keyboard.press('Escape');
  await walkToZ(a, 35.5);
  await a.keyboard.press('f');
  await wait(a, () => window.islandSnapshot().player.mode === 'sit');
  assert.equal((await readWorld(a)).player.surfaceId, 'temple-stage');
  await a.waitForTimeout(1000);
  await shot(a, 'stage');
  await a.keyboard.press('Escape');
  await walkToZ(a, 43.2);
  assert.equal((await readWorld(a)).player.area, 'hall');
  for (const [z, surface] of [[12, 'pier'], [-12, 'harbor']]) {
    await walkToZ(a, z);
    await a.keyboard.press('f');
    await wait(a, () => window.islandSnapshot().player.mode === 'sit');
    assert.equal((await readWorld(a)).player.surfaceId, surface);
    await a.waitForTimeout(1100);
    await shot(a, surface);
    await a.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ checks, errors }, null, 2));
  console.log('reservation, touch, stairs, stage, hall, pier and harbor OK');
} catch (err) {
  console.error(errors.slice(0, 3));
  for (const p of [a, b]) {
    if (!p || p.isClosed()) continue;
    const s = await readWorld(p).catch(() => null);
    console.error(s?.player, s?.nearby, s?.transport, s?.aura, s?.merit);
    await shot(p, p === a ? 'failure-a' : 'failure-b').catch(() => {});
  }
  throw err;
} finally {
  await Promise.all(browsers.map((browser) => browser.close()));
}
