// Run against the local solo server or the public Pages URL. State is sampled only for
// assertions and timing. Every displacement and action goes through browser input.
import assert from 'node:assert/strict';
import { faceCourse, walkToZ } from './courtyard-walk.mjs';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [url = 'http://127.0.0.1:4181/sigoku00/', dir = 'docs/courtyard-playtest/island', prefix = 'desktop'] =
  process.argv.slice(2);
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: 'ko-KR',
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
const page = await context.newPage(),
  cdp = await context.newCDPSession(page);
const errors = [],
  api = [],
  observations = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
page.on('request', (r) => {
  if (new URL(r.url()).pathname.includes('/api/')) api.push(r.url());
});
const read = () => page.evaluate(() => window.islandSnapshot());
const wait = (f, arg, timeout = 75000) => page.waitForFunction(f, arg, { timeout, polling: 'raf' });
const mode = (m) => wait((m) => window.islandSnapshot().player.mode === m, m, 9000);
const zTo = (z) => wait((z) => window.islandSnapshot().player.z <= z, z);
const pic = (key) =>
  page.screenshot({ path: path.join(dir, prefix + '-' + key + '.jpg'), type: 'jpeg', quality: 90 });
const start = performance.now();
async function log(label) {
  const { player: s, hp, timeLeft } = await read();
  const info = {
    hp,
    timeLeft,
    label,
    seconds: +((performance.now() - start) / 1000).toFixed(2),
    appearance: s.appearance,
    mode: s.mode,
    stage: s.stage,
    x: +s.x.toFixed(3),
    y: +s.y.toFixed(3),
    z: +s.z.toFixed(3),
    surface: s.surfaceId,
    falls: s.falls,
    cycles: s.cycles,
  };
  observations.push(info);
  console.log(label, info.seconds, info.z);
}
const hangul = (type) =>
  cdp.send('Input.dispatchKeyEvent', {
    type,
    key: 'ㅈ',
    code: 'KeyW',
    windowsVirtualKeyCode: 87,
    nativeVirtualKeyCode: 87,
  });
async function walkTo(z, { sprint = false } = {}) {
  if (sprint) await page.keyboard.down('Shift');
  await page.keyboard.down('ArrowUp');
  await zTo(z);
  await page.keyboard.up('ArrowUp');
  if (sprint) await page.keyboard.up('Shift');
}
async function launch(z, sprint, capture) {
  if (sprint) await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await zTo(z);
  await page.keyboard.press('Space');
  await mode('jump');
  await page.keyboard.up('w');
  if (sprint) await page.keyboard.up('Shift');
  const lifted = (await read()).player;
  // Another press while airborne must not add an impulse.
  await page.keyboard.press('Space');
  if (capture) {
    await page.waitForTimeout(195);
    await pic(capture);
  }
  return lifted;
}
try {
  await page.goto(url, { waitUntil: 'networkidle' });
  // A revalidated 304 has no body for the byte-for-byte revision check.
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const loadedModule = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/src/main.js'));
  await page.reload({ waitUntil: 'networkidle' });
  const mainBytes = await (await loadedModule).body();
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  assert.deepEqual(
    mainBytes,
    await readFile(new URL('../src/main.js', import.meta.url)),
    'Reload serves the tested revision',
  );
  const mainSha256 = createHash('sha256').update(mainBytes).digest('hex');
  await wait(() => window.islandSnapshot?.().drawCalls > 0);
  assert.equal((await read()).mode, 'solo');
  assert.equal((await read()).hp, 60);
  assert.equal((await read()).player.area, 'courtyard');
  await page.locator('#boot').waitFor({ state: 'hidden' });
  await faceCourse(page);
  await walkToZ(page, 9);
  assert.equal((await read()).player.surfaceId, 'pier');
  await pic('entry');
  await log('새 세션에서 새로고침 후 입장');
  await hangul('keyDown');
  await zTo(-3.1);
  await hangul('keyUp');
  await mode('idle');
  assert.equal((await read()).nearby, 'talk');
  await page.keyboard.press('f');
  await page.locator('#sheet[open]').waitFor();
  await page.locator('#walk-on').focus();
  await page.keyboard.press('Space');
  await page.locator('#sheet').waitFor({ state: 'hidden' });
  assert.ok(!(await read()).events.some((e) => e.name === 'jump'));
  await log('한글 전진·선배 대화·Space로 닫기');
  await walkTo(-46.3, { sprint: true });
  const first = await launch(-47.74, false);
  await wait(() => window.islandSnapshot().player.stage === 1);
  const landed = (await read()).player;
  assert.equal(landed.mode, 'idle');
  assert.ok(landed.z < first.z - 0.7);
  await page.waitForTimeout(135);
  assert.equal((await read()).player.z, landed.z);
  await log('첫 일반 도약·공중 관성·착지 정지');
  await launch(-60.7, false);
  await wait(() => window.islandSnapshot().player.falls === 1);
  assert.equal((await read()).player.surfaceId, 'steppingStone');
  await log('짧은 두 번째 도약 실패·안전 발판 복귀');
  await launch(-60.5, true, 'sprint');
  await wait(() => window.islandSnapshot().player.stage === 2);
  await page.getByText('개울을 건넜어요. 삼나무 사이로 난 길을 따라가세요.', { exact: true }).waitFor();
  await log('질주 도약 착지·다음 숲길 안내');
  await walkTo(-107.6, { sprint: true });
  await launch(-109.14, true);
  await mode('hang');
  await pic('hang');
  await mode('climb');
  await wait(() => window.islandSnapshot().player.stage === 3);
  await log('정면에서 두 손으로 턱을 잡아 올라섬');
  await walkTo(-175.4, { sprint: true });
  await page.keyboard.press('f');
  await mode('sit');
  await page.locator('#med-free').focus();
  await page.keyboard.press('Enter');
  await wait(() => window.islandSnapshot().player.cycles >= 1, null, 17000);
  await wait(() => window.islandSnapshot().merit === 5, null, 5000);
  await page.keyboard.press('Escape');
  await mode('idle');
  assert.equal((await read()).player.complete, false);
  await log('첫 호흡 후 중도 기립');
  await page.keyboard.press('f');
  await mode('sit');
  await page.locator('#med-free').focus();
  await page.keyboard.press('Enter');
  await wait(() => window.islandSnapshot().player.complete, null, 45000);
  assert.equal((await read()).player.cycles, 3);
  await wait(() => window.islandSnapshot().merit === 20, null, 5000);
  await log('다시 앉아 세 호흡 완주');
  await pic('summit');
  const pending = page.waitForEvent('download');
  await page.locator('#photo').click();
  const download = await pending;
  const photo = path.join(dir, prefix + '-photo.png');
  await download.saveAs(photo);
  const bytes = await readFile(photo);
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 1440);
  assert.equal(bytes.readUInt32BE(20), 900);
  assert.ok(bytes.length > 15000);
  const { events, drawCalls, triangles } = await read();
  assert.equal(events.filter((e) => e.name === 'jump').length, 4);
  await page.locator('#again').click();
  const afterWalk = (await read()).hp;
  assert.ok(afterWalk > 60 && afterWalk <= 64);
  assert.equal((await read()).merit, 20);
  assert.equal((await read()).player.stage, 0);
  assert.equal((await read()).player.surfaceId, 'pier');
  await log('PNG 저장·포구 재시작');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await wait(() => window.islandSnapshot?.().drawCalls > 0);
  assert.equal((await read()).merit, 20);
  assert.ok(Math.abs((await read()).hp - afterWalk) <= 1);
  await log('새로고침 후 혼자 수련 공덕 20점 유지');
  assert.deepEqual(api, []);
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(dir, prefix + '.json'),
    JSON.stringify(
      {
        url,
        browser: browser.version(),
        device: 'Chrome on macOS · keyboard / CDP Hangul key',
        viewport: [1440, 900],
        mainSha256,
        observations,
        events,
        drawCalls,
        triangles,
        apiRequests: api,
        errors,
        pngBytes: bytes.length,
      },
      null,
      2,
    ) + '\n',
  );
} finally {
  await browser.close();
}
