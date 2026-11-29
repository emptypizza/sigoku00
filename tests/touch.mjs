// Run with Playwright installed and Chrome available. The optional PLAYWRIGHT_MODULE
// environment variable can point to the index.mjs of a system-installed Playwright.
import assert from 'node:assert/strict';
import { faceCourse, walkToZ } from './courtyard-walk.mjs';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:4181/sigoku00/';
const directory = process.argv[3] ?? 'docs/courtyard-playtest/island';
const orientations = { portrait: { width: 390, height: 844 }, landscape: {width: 844, height: 390} };
await mkdir(directory, { recursive: true });

async function completeInOrientation(name, viewport) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let elapsedFrom = performance.now();
  const context = await browser.newContext({ viewport, screen: viewport, hasTouch: true,
    isMobile: true, deviceScaleFactor: 1, locale: 'ko-KR' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [], apiRequests = [], trail = [], entryAppearances = [];
  const sourceDigests = new Map();
  page.on('response', res => {
    const filename = new URL(res.url()).pathname.split('/').pop();
    if (['main.js','navigation.js'].includes(filename) && res.ok()) {
      sourceDigests.set(filename, res.body().then(bytes => createHash('sha256').update(bytes).digest('hex')));
    }
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', req => { if (/\/api\//.test(new URL(req.url()).pathname)) apiRequests.push(req.url()); });

  // Observe trusted touch contacts without emitting events or changing game state.
  await page.addInitScript(() => {
    const active = new Set();
    const observed = [];
    window.addEventListener('pointerdown', e => {
      if (!e.isTrusted || e.pointerType !== 'touch') return;
      active.add(e.pointerId);
      if (e.target.closest('#jump')) observed.push({ active: active.size, target: 'jump' });
    }, true);
    for (const type of ['pointerup','pointercancel']) {
      window.addEventListener(type, e => active.delete(e.pointerId), true);
    }
    window.readTouchAudit = () => observed.map(entry => ({...entry}));
  });

  const player = () => page.evaluate(() => window.islandSnapshot().player);
  const mark = async action => {
    const s = await player();
    const entry = { action, seconds: +((performance.now() - elapsedFrom) / 1000).toFixed(1), mode: s.mode,
      stage: s.stage, surface: s.surfaceId, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2),
      breathCycles: s.cycles, complete: s.complete };
    trail.push(entry);
    console.log(name, action, entry.z);
  };
  const wait = async (filter, arg, timeout = 115000) => {
    const handle = await page.waitForFunction(filter, arg, { timeout, polling: 'raf' });
    await handle.dispose();
  };
  const toZ = z => wait(z => window.islandSnapshot().player.z <= z, z);
  const atStage = n => wait(n => window.islandSnapshot().player.stage >= n, n);
  const isMode = mode => wait(m => window.islandSnapshot().player.mode === m, mode, 7000);
  const screenshot = label => page.screenshot({ path: path.join(directory, `mobile-${name}-${label}.png`) });
  const touches = new Map();
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...touches.values()] });
  const stick = { x: Math.round(viewport.width * 0.18), y: Math.round(viewport.height * 0.79), id: 1 };
  async function move(distance) {
    if (!touches.has(1)) {
      touches.set(1, stick);
      await send('touchStart');
    }
    touches.set(1, { ...stick, y: stick.y - distance });
    await send('touchMove');
  }
  async function endAll(type = 'touchEnd') {
    touches.clear();
    await send(type);
  }
  // The right half is the game's orbit control. Repeated swipes allow a half-turn
  // even on a narrow display without dragging outside the viewport.
  async function orbit(horizontalPixels) {
    let remaining = horizontalPixels;
    while (Math.abs(remaining) > 0.1) {
      const dx = Math.sign(remaining) * Math.min(Math.abs(remaining), viewport.width * 0.16);
      const finger = { x: viewport.width * 0.72, y: viewport.height * 0.45, id: 3 };
      touches.set(3, finger);
      await send('touchStart');
      touches.set(3, { ...finger, x: finger.x + dx });
      await send('touchMove');
      await endAll();
      remaining -= dx;
    }
  }
  async function jumpAndCoast() {
    const rect = await page.locator('#jump').boundingBox();
    assert.ok(rect, 'jump is visible');
    touches.set(2, {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 2});
    await send('touchStart');
    await isMode('jump');
    await endAll();
  }

  try {
    const wantedAppearance = name === 'portrait' ? 'girl' : 'boy';
    await page.goto(url);
    for (let attempt = 0; attempt < 20; attempt++) {
      await wait(() => typeof window.islandSnapshot === 'function');
      await page.locator('#boot').waitFor({state:'hidden'});
      entryAppearances.push((await player()).appearance);
      if (entryAppearances.at(-1) === wantedAppearance) break;
      if (attempt < 19) await page.reload();
    }
    assert.equal(entryAppearances.at(-1), wantedAppearance);
    const entrySha256 = await sourceDigests.get('main.js');
    const navigationSha256 = await sourceDigests.get('navigation.js');
    assert.ok(entrySha256 && navigationSha256, 'the browser received its game and guidance modules');
    if (process.env.EXPECTED_ENTRY_SHA256) assert.equal(entrySha256, process.env.EXPECTED_ENTRY_SHA256);
    if (process.env.EXPECTED_NAV_SHA256) assert.equal(navigationSha256, process.env.EXPECTED_NAV_SHA256);
    elapsedFrom = performance.now();
    assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true);
    assert.equal((await player()).area,'courtyard');
    await faceCourse(page,true);
    await walkToZ(page,9,true);
    assert.equal((await player()).surfaceId,'pier');
    await mark('entry');
    await orbit(Math.PI / 0.006);
    await wait(() => Math.abs(Math.abs(window.islandSnapshot().camera.yaw) - Math.PI) < 0.05);
    await page.waitForTimeout(520);
    await screenshot('novice-' + wantedAppearance);
    await orbit(-Math.PI / 0.006);
    await wait(() => Math.abs(window.islandSnapshot().camera.yaw) < 0.025);
    await mark('right-thumb orbit and restored heading');
    // Exercise a canceled gesture before beginning the route.
    await move(43);
    await toZ(8.55);
    await endAll('touchCancel');
    await isMode('idle');
    const stopped = await player();
    await page.waitForTimeout(160);
    assert.equal((await player()).z, stopped.z);
    await mark('touchcancel cleared the stick');

    if (name === 'portrait') {
      // A first walk includes the mentor and a gentler analogue walking pace.
      await move(17);
      await toZ(-3.8);
      await endAll();
      await page.locator('#action').tap();
      await page.locator('#walk-on').waitFor({ state:'visible' });
      await mark('spoke with the harbor mentor');
      await page.locator('#walk-on').tap();
      await move(17);
    } else {
      await move(44);
    }
    await toZ(-46.15);
    await move(28);
    await isMode('walk');
    await toZ(-47.72);
    await jumpAndCoast();
    await atStage(1);
    await isMode('idle');
    await mark('normal jump landed with hands released');

    await move(45);
    await toZ(-60.47);
    await jumpAndCoast();
    if (name === 'portrait') {
      await wait(() => window.islandSnapshot().player.y >= 3.4, null, 4000);
      await screenshot('sprint-jump');
    }
    await atStage(2);
    await isMode('idle');
    const farBankHint = await page.locator('#objective').innerText();
    assert.match(farBankHint, /개울을 건넜어요/);
    await mark('sprint jump landed with hands released');

    if (name === 'portrait') {
      await move(17);
      await toZ(-105);
    }
    await move(44);
    await toZ(-109.13);
    await jumpAndCoast();
    await isMode('hang');
    await mark('ledge caught');
    if (name === 'landscape') await screenshot('hang');
    await atStage(3);
    await mark('climbed onto lip');

    await move(name === 'portrait' ? 15 : 44);
    await toZ(-175.5);
    await endAll();
    await isMode('idle');
    const action = page.locator('#action');
    await action.waitFor({state:'visible'});
    const [a,b] = await Promise.all([action.boundingBox(), page.locator('#jump').boundingBox()]);
    const separated = a.x + a.width <= b.x || b.x + b.width <= a.x ||
      a.y + a.height <= b.y || b.y + b.height <= a.y;
    assert.ok(separated, 'jump and sit buttons have separate hit boxes');
    await action.tap();
    await isMode('sit');
    await page.locator('#med-free').tap();
    await atStage(4);
    await mark('three breaths complete');
    await screenshot('complete');
    const touchAudit = await page.evaluate(() => window.readTouchAudit());
    assert.equal(touchAudit.filter(row => row.target === 'jump' && row.active === 2).length, 3);
    assert.deepEqual(apiRequests, []);
    assert.deepEqual(errors, []);
    const result = { url, orientation: name, viewport, deviceScaleFactor: 1, browser: browser.version(),
      input: 'Headless Google Chrome on macOS, CDP simultaneous touch points and touchscreen.tap, no game-state writes',
      entrySha256, navigationSha256, farBankHint, appearance: wantedAppearance, entryAppearances, distinctHitBoxes: { jump: b, action: a }, touchAudit, apiRequests, errors, trail };
    await writeFile(path.join(directory, `mobile-${name}.json`), JSON.stringify(result,null,2) + '\n');
  } catch (error) {
    console.error(name, 'snapshot on failure', await player().catch(() => null), errors);
    await page.screenshot({path:path.join(directory, `mobile-${name}-failure.png`)}).catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
if (process.argv[4]) {
  const orientation = process.argv[4];
  assert.ok(orientations[orientation], 'expected portrait or landscape');
  await completeInOrientation(orientation,orientations[orientation]);
} else {
  for (const [name, viewport] of Object.entries(orientations)) await completeInOrientation(name, viewport);
}
