import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:4181/sigoku00/';
const output = process.argv[3] || 'docs/courtyard-playtest/edges.json';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, locale: 'ko-KR' });
  const errors = [],
    checks = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const get = () => page.evaluate(() => window.islandSnapshot().player);
  const until = (condition) =>
    page.waitForFunction(condition, undefined, { timeout: 12000, polling: 'raf' });
  const move = async (key, condition) => {
    await page.keyboard.down(key);
    try {
      await until(condition);
    } finally {
      await page.keyboard.up(key);
    }
  };
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  async function record(action) {
    const { x, y, z, area, mode, falls, surfaceId } = await get();
    checks.push({
      action,
      x: +x.toFixed(3),
      y: +y.toFixed(3),
      z: +z.toFixed(3),
      area,
      mode,
      falls,
      surfaceId,
    });
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await until(() => window.islandSnapshot?.().altarReady && document.querySelector('#boot').hidden);
  await page.locator('#world').focus();
  await page.evaluate(() => {
    const samples = [];
    function observe() {
      const { world, player: s } = window.islandSnapshot();
      samples.push({ world, area: s.area, mode: s.mode, x: s.x, y: s.y, z: s.z, falls: s.falls });
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
    window.readBoundarySamples = () => samples.slice();
  });
  await record('courtyard spawn');
  await page.keyboard.down('Shift');
  await move('a', () => window.islandSnapshot().player.x > 3.48);
  await move('s', () => window.islandSnapshot().player.z < 18.98);
  await hold('s', 500);
  assert.ok(Math.abs((await get()).z - 18.92) < 0.02);
  await record('port sign stops southward movement');
  await move('w', () => window.islandSnapshot().player.z > 26.2);
  await move('a', () => window.islandSnapshot().player.x > 4.48);
  await move('w', () => window.islandSnapshot().player.z > 27.93);
  await hold('w', 500);
  assert.ok(Math.abs((await get()).z - 27.97) < 0.02);
  await record('stone lantern stops northward movement');
  await move('d', () => window.islandSnapshot().player.x < 0.15);
  await move('w', () => window.islandSnapshot().player.z > 33.03);
  await move('a', () => window.islandSnapshot().player.x > 4.85);
  await move('w', () => window.islandSnapshot().player.z > 33.56);
  await hold('w', 400);
  const stopped = (await get()).z;
  assert.ok(Math.abs(stopped - 33.63) < 0.02);
  await page.keyboard.down('w');
  await page.keyboard.press('Space');
  await until(() => window.islandSnapshot().player.mode === 'jump');
  await until(() => window.islandSnapshot().player.mode === 'sprint');
  await page.keyboard.up('w');
  assert.equal((await get()).z, stopped);
  await record('closed front screen blocks standing and airborne passage');
  await move('d', () => window.islandSnapshot().player.x < 0.15);
  await page.keyboard.down('w');
  await page.keyboard.press('Space');
  await until(() => {
    const s = window.islandSnapshot().player;
    return s.area === 'hall' && s.mode === 'jump';
  });
  await record('jump through courtyard side of central door');
  await until(() => window.islandSnapshot().player.mode === 'sprint');
  await page.keyboard.up('w');
  await move('s', () => window.islandSnapshot().player.z < 35.1);
  await page.keyboard.down('s');
  await page.keyboard.press('Space');
  await until(() => {
    const s = window.islandSnapshot().player;
    return s.area === 'courtyard' && s.mode === 'jump';
  });
  await record('jump through inner side of central door');
  await until(() => window.islandSnapshot().player.mode === 'sprint');
  await page.keyboard.up('s');
  await move('s', () => window.islandSnapshot().player.z < 24.8);
  await move('a', () => window.islandSnapshot().player.mode === 'fall');
  await record('fell off the eastern courtyard bank');
  await until(() => window.islandSnapshot().player.falls === 1);
  await page.keyboard.up('Shift');
  const recovered = await get();
  assert.equal(recovered.area, 'courtyard');
  assert.ok(Math.abs(recovered.x) < 0.01 && Math.abs(recovered.z - 22) < 0.01);
  assert.equal(recovered.surfaceId, recovered.checkpoint.surfaceId);
  await record('recovered at original courtyard checkpoint');
  const samples = await page.evaluate(() => window.readBoundarySamples());
  const ids = new Set(samples.map((s) => JSON.stringify(s.world)));
  assert.equal(ids.size, 1);
  const crossings = [];
  let maximumStride = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i];
    if (b.falls !== a.falls) continue;
    const stride = Math.hypot(b.x - a.x, b.z - a.z);
    maximumStride = Math.max(maximumStride, stride);
    if (a.area !== b.area)
      crossings.push({ from: a.area, to: b.area, mode: b.mode, distance: +stride.toFixed(4) });
  }
  assert.ok(maximumStride < 0.43);
  assert.equal(crossings.length, 2);
  assert.ok(crossings.every((c) => c.mode === 'jump'));
  assert.deepEqual(errors, []);
  const result = {
    url,
    browser: browser.version(),
    date: new Date().toISOString(),
    viewport: [1200, 760],
    input:
      'Chrome keyboard events with Shift, WASD and Space. Read-only observation each animation frame.',
    frames: samples.length,
    worldInstances: ids.size,
    maximumHorizontalStepBeforeRespawn: +maximumStride.toFixed(4),
    crossings,
    checks,
    errors,
  };
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
