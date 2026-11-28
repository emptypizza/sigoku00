// Hold the two museum scans on a cold visit, then enter and use a mat with real input.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { readWorld, traceWalk } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [url = 'http://127.0.0.1:4181/sigoku00/', output] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, locale: 'ko-KR' });
let release;
const held = new Promise((resolve) => {
  release = resolve;
});
const requests = [],
  errors = [];
page.on('pageerror', (err) => errors.push(err.message));
await page.route('**/assets/hall/*.glb', async (route) => {
  requests.push(new URL(route.request().url()).pathname.split('/').pop());
  await held;
  await route.continue();
});
try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('#boot').waitFor({ state: 'hidden' });
  const opening = await readWorld(page);
  assert.equal(opening.player.area, 'courtyard');
  assert.equal(opening.altarReady, false);
  assert.deepEqual(requests.sort(), ['bodhisattva.glb', 'buddha.glb']);
  const crossing = await traceWalk(page, 36, false, ['courtyard', 'hall']);
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.islandSnapshot().player.mode === 'pray');
  await page.keyboard.press('f');
  await page.waitForFunction(() => window.islandSnapshot().practice.totals.pray === 1);
  assert.equal((await readWorld(page)).altarReady, false);
  release();
  await page.waitForFunction(() => window.islandSnapshot().altarReady);
  const restored = await readWorld(page);
  assert.deepEqual(restored.world, opening.world);
  assert.equal(restored.player.mode, 'pray');
  assert.deepEqual(errors, []);
  const evidence = {
    url,
    checkedAt: new Date().toISOString(),
    browser: browser.version(),
    delayedResponses: requests,
    areaAtOpening: opening.player.area,
    enteredBeforeScans: true,
    prayerBeadsBeforeScans: 1,
    scansReadyDuringPrayer: restored.altarReady,
    crossing,
    errors,
  };
  if (output) await writeFile(output, JSON.stringify(evidence, null, 2) + '\n');
  console.log(
    'Entered the hall and turned a bead before either scan arrived; both appeared during prayer.',
  );
} finally {
  release();
  await browser.close();
}
