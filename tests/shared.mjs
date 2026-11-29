// Two real browser processes walk the full course. Snapshots only observe the game.
// PLAYWRIGHT_MODULE can point to the index.mjs of an existing Playwright installation.
import assert from 'node:assert/strict';
import { faceCourse, walkToZ } from './courtyard-walk.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LANDMARKS } from '../src/course.js';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:4180/';
const out = process.argv[3] || 'docs/courtyard-playtest/island-shared';
const viewport = { width: 1440, height: 900 };
const reports = [];
const errors = [];
const timeout = 120_000;

function record(check, data) {
  reports.push({ check, ...data });
  console.log(check, data);
}

async function observe(page, actor, criteria, options = {}) {
  const handle = await page.waitForFunction(({ actor, criteria }) => {
    const snapshot = window.islandSnapshot?.();
    const state = actor === 'local' ? snapshot?.player : snapshot?.peers[0];
    if (!state) return false;
    for (const [key, expectation] of Object.entries(criteria)) {
      const actual = state[key];
      if (typeof expectation === 'object' && expectation !== null) {
        if ('min' in expectation && !(actual >= expectation.min)) return false;
        if ('max' in expectation && !(actual <= expectation.max)) return false;
      } else if (actual !== expectation) return false;
    }
    return state;
  }, { actor, criteria }, { polling: 'raf', timeout: options.timeout || timeout });
  const result = await handle.jsonValue();
  await handle.dispose();
  return result;
}

const local = (page, criteria) => observe(page, 'local', criteria);
const remote = (page, criteria) => observe(page, 'peer', criteria);
const state = page => page.evaluate(() => window.islandSnapshot().player);
const nearZ = (page, z) => local(page, { z: { max: z } });

async function forward(page, sprint = false) {
  if (sprint) await page.keyboard.down('Shift');
  await page.keyboard.down('w');
}
async function stop(page) {
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
}
async function moveTo(page, z) {
  await forward(page, true);
  await nearZ(page, z);
  await stop(page);
}
async function firstStone(page) {
  await forward(page, true);
  await nearZ(page, -46.1);
  await page.keyboard.up('Shift');
  await nearZ(page, -47.68);
  await page.keyboard.press('Space');
  await local(page, { mode: 'jump' });
  await stop(page);
  await local(page, { stage: 1, mode: 'idle' });
  console.log('첫 발판 착지');
}
async function crossCreek(page) {
  await firstStone(page);
  await forward(page, true);
  await nearZ(page, -60.44);
  await page.keyboard.press('Space');
  await local(page, { mode: 'jump' });
  await stop(page);
  await local(page, { stage: 2, mode: 'idle' });
  console.log('개울 건넘');
}
async function grabLedge(page) {
  await forward(page, true);
  await nearZ(page, -109.00);
  await page.keyboard.press('Space');
  await local(page, { mode: 'jump' });
  await stop(page);
  await local(page, { stage: 3, mode: 'idle' });
}
async function summit(page) {
  await moveTo(page, -175.0);
  await local(page, { surfaceId: 'summit' });
  await page.waitForFunction(() => window.islandSnapshot().nearby === 'sit');
}
async function enterIsland(page) {
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await local(page, { mode: 'idle' });
  await page.locator('#world').focus();
}
const photo = (page, name) => page.screenshot({ path: join(out, 'shared-' + name + '.jpg'), type: 'jpeg', quality: 88 });
async function turnView(page, x1, y1, x2, y2) {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
}
async function resetThroughJournal(page) {
  await page.locator('#journal-open').click();
  await page.locator('#restart-run').click();
  await local(page, { stage: 0, surfaceId: 'pier' });
}

function stationary(p) {
  return { x: p.x, y: p.y, z: p.z, stage: p.stage, checkpoint: p.checkpoint, falls: p.falls, seat: p.seat };
}

const browserA = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
let browserB;
let a, b;
try {
  browserB = await webkit.launch();
  await mkdir(out, { recursive: true });
  a = await browserA.newPage({ viewport, deviceScaleFactor: 1, locale: 'ko-KR' });
  b = await browserB.newPage({ viewport, deviceScaleFactor: 1, locale: 'ko-KR' });
  await Promise.all([enterIsland(a), enterIsland(b)]);
  const first = await state(a);
  assert.ok(['boy', 'girl'].includes(first.appearance));
  let second = await state(b);
  let draws = 1;
  while (first.appearance === second.appearance && draws < 20) {
    await b.reload({ waitUntil: 'domcontentloaded', timeout: 90_000 });
    second = await local(b, { mode: 'idle' });
    draws++;
  }
  assert.ok(['boy', 'girl'].includes(second.appearance));
  assert.notEqual(first.appearance, second.appearance);
  await Promise.all([
    remote(a, { mode: 'idle', appearance: second.appearance }),
    remote(b, { mode: 'idle', appearance: first.appearance }),
  ]);
  record('두 브라우저 입장과 외형 일치', {
    chrome: browserA.version(), webkit: browserB.version(), viewport,
    chromeAppearance: first.appearance, webkitAppearance: second.appearance, webkitEntries: draws,
  });

  await Promise.all([a,b].map(async p => {
    await p.locator('#boot').waitFor({state:'hidden'});
    await faceCourse(p);
    await walkToZ(p, 9);
  }));
  await b.keyboard.down('d');
  await local(b, { x: { min: 1.05 } });
  await b.keyboard.up('d');
  await Promise.all([crossCreek(a), crossCreek(b)]);
  console.log('양쪽 개울 통과');
  await Promise.all([moveTo(b, -105.2), moveTo(a, -98)]);
  const observerBefore = stationary(await state(b));
  const witness = (async () => {
    const sprint = await remote(b, { mode: 'sprint', z: { max: -102 } });
    const jump = await remote(b, { mode: 'jump', z: { max: -109 } });
    await photo(b, 'remote-jump');
    const hang = await remote(b, { mode: 'hang' });
    await photo(b, 'remote-hang');
    const climb = await remote(b, { mode: 'climb', phase: { min: .26 } });
    await photo(b, 'remote-climb');
    const top = await remote(b, { mode: 'idle', z: { max: -111.35 } });
    const edge = LANDMARKS.ledge;
    assert.ok(hang.y < edge.y && hang.z > edge.z);
    assert.ok(climb.y > hang.y);
    assert.ok(Math.abs(top.y - edge.y) < .045);
    assert.equal(hang.contacts.length, 2);
    for (const { palm } of hang.contacts) {
      assert.ok(Math.abs(palm.y - edge.y) < .04);
      assert.ok(Math.abs(palm.z - edge.z) < .04);
    }
    for (const { foot } of top.contacts) {
      assert.ok(Math.abs(foot.y - edge.y) < .06);
      assert.ok(foot.z < edge.z);
    }
    record('WebKit에서 Chrome 수련생 관찰', { sprint, jump, hang, climb, top });
  })();
  await Promise.all([grabLedge(a), witness]);
  assert.deepEqual(stationary(await state(b)), observerBefore);

  await Promise.all([summit(a), (async () => { await grabLedge(b); await summit(b); })()]);
  await a.keyboard.press('f');
  const seatA = await local(a, { mode: 'sit', appearance: first.appearance });
  await a.locator('#med-free').click();
  await b.keyboard.press('f');
  const seatB = await local(b, { mode: 'sit', appearance: second.appearance });
  await b.locator('#med-free').click();
  assert.notEqual(seatA.seat, seatB.seat);
  await Promise.all([remote(a, { mode: 'sit', seat: seatB.seat }), remote(b, { mode: 'sit', seat: seatA.seat })]);
  const inhaleA = await remote(b, { mode: 'sit', breath: { min: .65 } });
  await photo(b, 'two-seats');
  const exhaleA = await remote(b, { mode: 'sit', breath: { max: .4 } });
  await turnView(b, 480, 430, 1030, 392);
  await photo(b, 'two-faces');
  await turnView(b, 1030, 392, 480, 430);
  record('두 자리와 원격 호흡', { seatA: seatA.seat, seatB: seatB.seat, xA: seatA.x, xB: seatB.x, inhale: inhaleA.breath, exhale: exhaleA.breath });

  const bBeforeFall = await state(b);
  await a.keyboard.press('Escape');
  await local(a, { mode: 'idle', seat: null });
  await remote(b, { mode: 'idle', seat: null });
  await a.keyboard.down('Shift');
  await a.keyboard.down('d');
  await local(a, { mode: 'fall' });
  await a.keyboard.up('d');
  await a.keyboard.up('Shift');
  await local(a, { falls: 1, surfaceId: 'summit', mode: 'idle' });
  const bAfterFall = await state(b);
  assert.deepEqual(stationary(bAfterFall), stationary(bBeforeFall));
  assert.equal(bAfterFall.mode, 'sit');
  await resetThroughJournal(a);
  await remote(b, { z: { min: 8.98 } });
  const bAfterRestart = await state(b);
  assert.deepEqual(stationary(bAfterRestart), stationary(bAfterFall));
  assert.equal(bAfterRestart.mode, 'sit');
  assert.equal((await state(a)).appearance, first.appearance);
  assert.ok(!bBeforeFall.complete && !bAfterRestart.complete);
  assert.ok(bAfterRestart.cycles + bAfterRestart.phase > bBeforeFall.cycles + bBeforeFall.phase);
  await local(b, { cycles: 3, complete: true });
  record('기립·추락·재시작 때 다른 사람의 호흡 유지', { bBeforeFall, bAfterFall, bAfterRestart, finalCycles: (await state(b)).cycles });

  // Keep WebKit seated at the summit as Chrome retraces the entire route.
  await a.locator('#world').focus();
  await crossCreek(a);
  await grabLedge(a);
  await summit(a);
  await a.keyboard.press('f');
  const returned = await local(a, { mode: 'sit' });
  await a.locator('#med-free').click();
  await remote(b, { mode: 'sit', seat: returned.seat });
  assert.notEqual(returned.seat, seatB.seat);
  await local(a, { complete: true, cycles: 3 });
  await a.close();
  a = null;
  await b.waitForFunction(() => window.islandSnapshot().peers.length === 0);
  await b.keyboard.press('Escape');
  await local(b, { mode: 'idle' });
  // Walk whichever way brings the observer closest to the disconnected trainer's seat.
  const otherSeatX = returned.x;
  for (const key of ['a', 'd']) {
    const current = await state(b);
    if (Math.abs(current.x - otherSeatX) < .6) break;
    await b.keyboard.down(key);
    await b.waitForTimeout(180);
    const probe = await state(b);
    if (Math.abs(probe.x - otherSeatX) < Math.abs(current.x - otherSeatX)) {
      await b.waitForFunction(x => Math.abs(window.islandSnapshot().player.x - x) < .35, otherSeatX, { timeout: 5000 });
    }
    await b.keyboard.up(key);
  }
  await b.keyboard.press('f');
  const reused = await local(b, { mode: 'sit' });
  assert.equal(reused.seat, returned.seat);
  record('연결 종료 뒤 좌석 재사용', { leftSeat: returned.seat, reusedSeat: reused.seat });
  assert.deepEqual(errors, []);
  await writeFile(join(out, 'shared-results.json'), JSON.stringify({ url, viewport, errors, checks: reports }, null, 2) + '\n');
} catch (err) {
  for (const [key, page] of [['a', a], ['b', b]]) {
    if (!page || page.isClosed()) continue;
    const snapshot = await page.evaluate(() => window.islandSnapshot?.()).catch(() => null);
    console.error('Last ' + key + ' state', JSON.stringify(snapshot)?.slice(0,1800));
    await page.screenshot({ path: '/tmp/sigoku-shared-failure-' + key + '.jpg', type: 'jpeg' }).catch(() => {});
  }
  console.error('Page errors', errors);
  throw err;
} finally {
  await browserB?.close();
  await browserA.close();
}
