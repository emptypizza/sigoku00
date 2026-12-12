// Two independent browsers. Inputs are keyboard, touch and the journal, no state injection.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4408/?ws=ws://127.0.0.1:8808/ws');
const out = process.argv[3] || '/tmp/windknot-emote-play';
const room = 'express-' + crypto.randomUUID().slice(0, 10);
url.searchParams.set('room', room);
await mkdir(out, { recursive: true });
const browsers = [], errors = [], checks = [], packets = new Map();
const shot = (p, name) => p.screenshot({ path: join(out, name + '.png') });
const wait = (p, f, arg, timeout = 8000) => p.waitForFunction(f, arg, { timeout });
const shown = (p, kind, sender = 'visitor', timeout = 4000) =>
  p.locator('.emote-bubble[data-kind="' + kind + '"][data-sender="' + sender + '"]').waitFor({ timeout });
const ready = (p) => wait(p, () => window.islandSnapshot?.().transport === 'worker' &&
  !document.querySelector('#island').inert, null, 20000);
function record(label, details = {}) {
  checks.push({ label, ...details });
  console.log(label, details);
}
async function open(touch) {
  const browser = await chromium.launch({ channel: 'chrome' });
  browsers.push(browser);
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const p = await browser.newPage({ viewport, screen: viewport, locale: 'ko-KR',
    deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  p.setDefaultTimeout(8000);
  packets.set(p, []);
  p.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
    if (typeof payload !== 'string' || !payload.includes('"emote"')) return;
    const msg = JSON.parse(payload);
    if (msg.t === 'emote') packets.get(p).push({ kind: msg.kind, bot: msg.bot });
  }));
  p.on('pageerror', (error) => errors.push(error.message));
  p.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 140)); });
  p.on('requestfailed', (r) => { if (r.resourceType() === 'script') errors.push(r.url()); });
  await p.goto(url.href, { waitUntil: 'domcontentloaded' });
  await ready(p);
  assert.equal((await readWorld(p)).room, room);
  return p;
}
async function palette(p, touch = false) {
  await wait(p, () => !document.querySelector('.emote-trigger').disabled);
  if (touch) await p.tap('#emote-touch');
  else await p.keyboard.press('c');
  await p.locator('#emote-menu').waitFor();
}
async function send(p, id, touch = false) {
  await palette(p, touch);
  const selector = '[data-emote="' + id + '"]';
  if (touch) await p.tap(selector);
  else await p.click(selector);
  await shown(p, id, 'self');
}
async function checkValues(p) {
  const s = await readWorld(p);
  assert.equal(s.merit, 0);
  assert.equal(s.hp, Math.ceil((s.timeLeft.split(':').map(Number).reduce((m, n) => m * 60 + n)) / 60));
  assert.ok(s.hp > 0 && s.hp <= 60);
}
async function noOverlap(p) {
  const boxes = await p.evaluate(() => [...document.querySelectorAll(
    '.emote-bubble, #merit, .hp-vessel, .hp-caption')].map((el) => ({
      bubble: el.classList.contains('emote-bubble'), ...el.getBoundingClientRect().toJSON(),
    })));
  const bubbles = boxes.filter((b) => b.bubble);
  assert.ok(bubbles.length);
  for (const b of bubbles) {
    assert.ok(b.left >= 0 && b.right <= p.viewportSize().width && b.top >= 0);
    for (const c of boxes) if (c !== b)
      assert.ok(b.right <= c.left || b.left >= c.right || b.bottom <= c.top || b.top >= c.bottom);
  }
}

try {
  const [a, b] = await Promise.all([open(false), open(true)]);
  for (const p of [a,b]) await wait(p, () => window.islandSnapshot().peers.filter((v) => !v.bot).length === 1);
  await palette(a);
  await palette(b, true);
  await a.waitForTimeout(250);
  await Promise.all([shot(a, 'desktop-menu'), shot(b, 'touch-menu')]);
  assert.equal(await a.locator('#emote-grid > button').count(), 8);
  await b.touchscreen.tap(80, 275);
  await b.locator('#emote-menu').waitFor({ state: 'hidden' });
  await a.keyboard.press('Escape');
  assert.equal(await a.locator('#emote-layer').isVisible(), false);
  record('8 choices, cancel on both devices');

  // The resident finishes its opening exercise before the greeting.
  await a.waitForTimeout(2300);
  await palette(a);
  const when = performance.now();
  await a.keyboard.press('Enter');
  await Promise.all([shown(a, 'wave', 'self'), shown(b, 'wave')]);
  record('keyboard to touch', { ms: Math.round(performance.now() - when) });
  await a.keyboard.press('c');
  assert.equal(await a.locator('#emote-layer').isVisible(), false);
  await wait(a, () => document.querySelector('.emote-bubble[data-sender="reply"]'), null, 2450);
  await a.waitForTimeout(260);
  await shot(a, 'resident');
  assert.equal(await a.locator('.emote-bubble[data-sender="reply"]').count(), 1);
  assert.equal(packets.get(b).filter((e) => e.kind === 'wave' && !e.bot).length, 1);
  record('one resident reply, no repeated wave');
  await a.locator('.emote-bubble').first().waitFor({ state: 'hidden' });

  await a.keyboard.down('d');
  await wait(a, () => window.islandSnapshot().player.x < -1.15);
  await a.keyboard.up('d');
  await walkToZ(a, 21);
  await a.keyboard.down('s');
  await wait(a, () => Math.cos(window.islandSnapshot().player.yaw) > 0.9);
  await a.keyboard.up('s');
  await a.waitForTimeout(320);
  await palette(a);
  await a.keyboard.press('ArrowRight');
  await a.keyboard.press('Enter');
  await shown(b, 'laugh');
  await wait(b, () => window.islandSnapshot().peers.some((v) => !v.bot && v.expression === 'laugh'));
  await b.waitForTimeout(350);
  await shot(b, 'touch-laugh');
  await send(b, 'shy', true);
  await shown(a, 'shy');
  await a.waitForTimeout(320);
  await Promise.all([shot(a, 'desktop-together'), shot(b, 'touch-together')]);
  for (const p of [a, b]) { await noOverlap(p); await checkValues(p); }
  record('simultaneous exchange, movement, HUD, unchanged HP and merit');

  await walkToZ(a, 26);
  await send(a, 'thanks');
  await shown(b, 'thanks');
  assert.equal(await b.locator('.emote-bubble[data-sender="visitor"] span').count(), 0);
  await shot(b, 'far');
  record('6 to 12 metres, icon only');
  await walkToZ(a, 32);
  await b.waitForTimeout(250);
  const count = packets.get(b).length;
  await send(a, 'wow');
  await b.waitForTimeout(650);
  assert.equal(packets.get(b).slice(count).some((evt) => !evt.bot), false);
  record('beyond 12 metres, no packet');

  await walkToZ(a, 18);
  await a.keyboard.press('f');
  await a.locator('#med-rhythm').waitFor();
  await a.waitForTimeout(900);
  await a.keyboard.press('c');
  assert.equal(await a.locator('#emote-menu').isVisible(), false);
  await send(b, 'thanks', true);
  await shown(a, 'thanks');
  const quiet = a.locator('.emote-bubble.quiet[data-sender="visitor"]');
  assert.equal(await quiet.count(), 1);
  assert.equal(await quiet.locator('span').count(), 0);
  await shot(a, 'meditating');
  await quiet.waitFor({ state: 'hidden', timeout: 2300 });
  const seated = await readWorld(a);
  assert.equal(seated.player.mode, 'sit');
  assert.equal(seated.meditation.stage, 'choose');
  assert.ok(seated.peers.every((v) => v.expression === null));
  await a.keyboard.press('Escape');
  record('meditation, small icon then silence');

  await a.keyboard.press('m');
  await a.selectOption('#emote-bots', 'people');
  await a.click('#emote-settings summary');
  await a.check('#emote-people input');
  await shot(a, 'controls');
  await a.click('#sheet .close');
  await send(b, 'pout', true);
  await a.waitForTimeout(500);
  assert.equal(await a.locator('.emote-bubble[data-sender="visitor"]').count(), 0);
  assert.equal((await readWorld(a)).peers.find((v) => !v.bot).expression, null);
  await a.reload({ waitUntil: 'domcontentloaded' });
  await ready(a);
  assert.equal(await a.locator('.emote-bubble').count(), 0);
  await a.keyboard.press('m');
  assert.equal(await a.inputValue('#emote-bots'), 'people');
  assert.equal(await a.isChecked('#emote-people input'), false);
  await a.selectOption('#emote-bots', 'replies');
  await a.uncheck('#emote-enabled');
  await a.click('#sheet .close');
  await a.keyboard.press('c');
  assert.equal(await a.locator('#emote-menu').isVisible(), false);
  await a.keyboard.press('m');
  await a.check('#emote-enabled');
  await a.click('#sheet .close');
  record('journal, session mute, reconnect, saved bot setting, global toggle');

  await a.emulateMedia({ reducedMotion: 'reduce' });
  await send(b, 'cry', true);
  await shown(a, 'cry');
  assert.equal((await readWorld(a)).peers.find((v) => !v.bot).expression, null);
  await shot(a, 'reduced-motion');
  record('reduced motion, message without gesture');
  await a.emulateMedia({ reducedMotion: 'no-preference' });
  await send(a, 'sorry');
  await shown(b, 'sorry');
  await checkValues(a);
  await checkValues(b);
  await a.keyboard.press('e');
  await wait(a, () => window.islandSnapshot().expression === null);
  await wait(a, () => window.islandSnapshot().merit === -10);
  await wait(b, () => window.islandSnapshot().merit === 5);
  for (const p of [a, b]) assert.equal(await p.textContent('#hp-delta'), '+1 HP');
  record('eight expressions, normal punch interrupts gesture and still awards HP/merit');
  assert.deepEqual(errors, []);
} catch (error) {
  for (const [p, events] of packets) {
    console.error(p.viewportSize(), events);
    await shot(p, 'failure-' + p.viewportSize().width).catch(() => {});
  }
  console.error(errors);
  throw error;
} finally {
  await Promise.all(browsers.map((browser) => browser.close()));
  await writeFile(join(out, 'checks.json'), JSON.stringify({ room, checks, errors }, null, 2));
}
