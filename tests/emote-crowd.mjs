// Two real renderers plus 98 stationary WebSocket clients on an isolated loopback Worker.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { EMOTES } from '../src/emotes.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const port = Number(process.argv[2] || 8808);
const host = Number(process.argv[3] || 4408);
const out = process.argv[4] || '/tmp/windknot-crowd';
await mkdir(out, { recursive: true });
const room = 'crowd-' + crypto.randomUUID().slice(0, 8);
const worker = 'ws://127.0.0.1:' + port + '/ws';
const browsers = [], sockets = [], errors = [];
function connect(i) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(worker + '?room=' + room);
    sockets.push(ws);
    ws.onerror = () => reject(new Error('Socket ' + i));
    const timer = setTimeout(() => reject(new Error('Timed out ' + i)), 10000);
    ws.onmessage = ({ data }) => {
      if (!data.includes('"welcome"')) return;
      clearTimeout(timer);
      const row = Math.floor(i / 10);
      const z = 19 + row * 0.92;
      ws.send(JSON.stringify({ t: 'move', state: {
        area: 'courtyard', surfaceId: 'courtyard', mode: 'idle', yaw: 0, x: ((i % 10) - 4.5) * 0.95,
        z, y: 1.25 + row * 0.12, phase: 0, stage: 0, cycles: 0, breath: 0,
      } }));
      resolve();
    };
  });
}
async function screen(mobile) {
  const browser = await chromium.launch({ channel: 'chrome' });
  browsers.push(browser);
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const p = await browser.newPage({ viewport, screen: viewport, deviceScaleFactor: 1,
    locale: 'ko-KR', isMobile: mobile, hasTouch: mobile });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 120)); });
  await p.goto('http://127.0.0.1:' + host + '/?ws=' + worker + '&room=' + room);
  await p.waitForFunction((size) => window.islandSnapshot?.().peers.length === size, mobile ? 104 : 103, { timeout: 30000 });
  return p;
}
async function verify(p, limit) {
  await p.waitForFunction((n) => document.querySelectorAll('.emote-bubble').length === n &&
    window.islandSnapshot().peers.filter((v) => !v.bot && v.expression).length === 98,
    limit, { timeout: 4500 });
  const screen = await p.evaluate(() => {
    const boxes = (selector) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
    const bubbles = boxes('.emote-bubble');
    const hud = boxes('.hp-vessel, .hp-caption, #merit, .touch-actions, #action:not([hidden])').filter((b) => b.width);
    const s = window.islandSnapshot();
    const visible = [...bubbles, ...boxes('.nameplate:not([hidden])')];
    const clear = visible.every((a) => a.x >= 0 && a.y >= 0 && a.right <= innerWidth && a.bottom <= innerHeight &&
      [...hud, ...visible].every((b) => a === b || a.right <= b.left || b.right <= a.left ||
        a.bottom <= b.top || b.bottom <= a.top));
    return { width: innerWidth, users: 1 + s.peers.filter((v) => !v.bot).length,
      active: s.peers.filter((v) => !v.bot && v.expression).length,
      bubbles: bubbles.length, visibleNames: boxes('.nameplate:not([hidden])').length, clear };
  });
  await p.screenshot({ path: join(out, 'crowd-' + screen.width + '.png') });
  console.log(screen);
  assert.ok(screen.clear);
  assert.equal(screen.users, 100);
  assert.equal(screen.bubbles, limit);
  await p.waitForFunction(() => !document.querySelector('.emote-bubble'), null, { timeout: 6500 });
}

try {
  for (let i = 0; i < 98; i += 7)
    await Promise.all(Array.from({ length: 7 }, (_, j) => connect(i + j)));
  const desktop = await screen(false);
  const touch = await screen(true);
  for (const [i, ws] of sockets.entries()) ws.send(JSON.stringify({
    t: 'emote', kind: EMOTES[i % EMOTES.length].id,
  }));
  await Promise.all([verify(desktop, 5), verify(touch, 3)]);
  assert.deepEqual(errors, []);
} finally {
  for (const ws of sockets) ws.close();
  await Promise.all(browsers.map((b) => b.close()));
}
