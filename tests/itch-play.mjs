// Run against an itch-only local Worker (8820) or the release. The default
// intercepts every checkout. --forms opens the public GET forms without paying.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const live = process.argv[2] === 'live', touch = process.argv[3] === 'touch';
const forms = process.argv.includes('--forms');
const output = process.argv[4] || '/tmp/sigoku00-itch';
const host = live ? 'https://emptypizza.github.io/sigoku00/' : 'http://127.0.0.1:4417/';
const api = 'https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support';
const account = 'https://gghf.itch.io/';
const slugs = ['nomadgirls', 'cakedebate', 'airport-girl-momo'];
const titles = ['길건너용사들', '도쫀쿠 배틀', 'ICN Airport Girl'];
const expected = slugs.map((slug) => account + slug + '/donate');
const browser = touch ? await webkit.launch({ executablePath: process.env.WEBKIT_BINARY }) :
  await chromium.launch({ channel: 'chrome' });
const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const ctx = await browser.newContext({ locale: 'ko-KR', viewport, screen: viewport,
  deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
const errors = [], visits = [], checks = [];
let apiReads = 0;
ctx.setDefaultTimeout(14000);
ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
await ctx.route(api + '**', async (r) => {
  const req = r.request();
  if (req.method() !== 'GET' || req.url() !== api || req.headers().referer) {
    errors.push('unexpected API call');
    return r.abort();
  }
  apiReads++;
  if (live) return r.continue();
  const response = await r.fetch({ url: 'http://127.0.0.1:8820/support', headers: { Origin: new URL(host).origin } });
  await r.fulfill({ response });
});
await ctx.route(account + '**', async (r) => {
  const req = r.request();
  const visit = { method: req.method(), url: req.url(), referrer: req.headers().referer || '' };
  // WebKit also requests the public form's own web manifest after navigation.
  if (forms && !req.isNavigationRequest() && visit.method === 'GET' &&
      visit.url === account + 'static/manifest.json' && expected.includes(visit.referrer))
    return r.continue();
  visits.push(visit);
  if (!req.isNavigationRequest() || visit.referrer || visit.method !== 'GET' || !expected.includes(visit.url)) {
    errors.push('unexpected itch.io request');
    return r.abort();
  }
  if (forms) return r.continue();
  await r.fulfill({ contentType: 'text/html', body: '<p>Local navigation test</p>' });
});
const p = await ctx.newPage();
const tap = (s) => touch ? p.tap(s) : p.click(s);
const shot = async (label) => {
  await p.waitForTimeout(330);
  await p.screenshot({ path: join(output, label + '.png') });
};
const game = new URL(host);
game.searchParams.set('v', '1.7.1');
game.searchParams.set('room', 'test-' + crypto.randomUUID().slice(0, 10));
if (!live) game.searchParams.set('ws', 'ws://127.0.0.1:8820/ws');
try {
  await mkdir(output, { recursive: true });
  await p.goto(game.href);
  await p.waitForFunction(() => window.islandSnapshot?.().transport === 'worker');
  await tap('#journal-open');
  assert.equal(apiReads, 0);
  await tap('#journal-support');
  await p.waitForSelector('.tea-itch');
  assert.equal(await p.isVisible('.tea-funds'), false);
  assert.match(await p.innerText('.tea-itch'), /다른 게임 3편/);
  await shot('itch-home');
  await tap('.tea-itch');
  await p.waitForSelector('#tea-projects:visible');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'tea-title');
  assert.equal(await p.isVisible('.tea-clock'), true);
  assert.equal(await p.isVisible('#tea-send'), false);
  assert.match(await p.innerText('.tea-destination'), /바람매듭 전용 후원은 준비 중/);
  const anchors = p.locator('.tea-project-list a');
  assert.deepEqual(await anchors.evaluateAll((as) => as.map(a =>
    [a.href, a.rel, a.target, a.referrerPolicy, a.querySelector('strong').textContent])),
    expected.map((url, i) => [url, 'noopener noreferrer', '_blank', 'no-referrer', titles[i]]));
  assert.equal(await p.getAttribute('.tea-navigation a', 'href'), account);
  assert.deepEqual(visits, []);
  await shot('itch-picker');
  for (const [i, url] of expected.entries()) {
    const [popup] = await Promise.all([ctx.waitForEvent('page'), tap('[data-project="' + slugs[i] + '"]')]);
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(popup.url(), url);
    assert.ok(await popup.evaluate(() => !opener && !document.referrer));
    if (forms) {
      assert.ok((await popup.innerText('h1')).includes(titles[i]));
      assert.equal(await popup.innerText('.author a'), 'GGHF');
      assert.ok(await popup.locator('button.checkout_btn').first().isVisible());
      assert.equal(await popup.inputValue('input.email_input'), '');
      if (live && !i) await popup.screenshot({ path: join(output, 'itch-form.png') });
    }
    await popup.close();
    await p.bringToFront();
    assert.equal(await p.isVisible('#tea-projects'), true);
    checks.push({ project: slugs[i], title: titles[i], noOpener: true, noReferrer: true, publicForm: forms });
  }
  assert.deepEqual(visits.map((v) => v.url), expected);
  if (touch) await tap('.tea-back');
  else await p.keyboard.press('Escape');
  await p.waitForSelector('.tea-itch:visible');
  assert.equal(await p.evaluate(() => document.activeElement.className), 'tea-itch');
  assert.equal(await p.isVisible('#support[open]'), true);
  assert.equal(await p.isVisible('#sheet[open]'), true);
  await tap('.tea-itch');
  await tap('.tea-close');
  await tap('#journal-support');
  await p.waitForSelector('.tea-itch:visible');
  assert.equal(await p.isVisible('#tea-projects'), false);
  const state = await p.evaluate(() => {
    const { hp, merit, gameOver, transport } = window.islandSnapshot();
    return { hp, merit, gameOver, transport };
  });
  assert.deepEqual(state, { hp: 60, merit: 0, gameOver: false, transport: 'worker' });
  const page = await ctx.newPage();
  let sockets = 0;
  page.on('websocket', () => sockets++);
  await page.goto(host + 'support/?room=private&url=https%3A%2F%2Finvalid.example');
  await page.click('.tea-itch');
  assert.deepEqual(await page.locator('.tea-project-list a').evaluateAll(as => as.map(a => a.href)), expected);
  await page.screenshot({ path: join(output, 'itch-standalone.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.tea-itch:visible');
  assert.equal(sockets, 0);
  if (touch) {
    await p.setViewportSize({ width: 668, height: 375 });
    await tap('.tea-itch');
    await shot('itch-landscape');
  }
  assert.deepEqual(errors, []);
  const log = { live, touch, forms, checks, visits, state, apiReads, standaloneSockets: sockets, errors };
  await writeFile(join(output, 'itch.json'), JSON.stringify(log, null, 2));
  console.log({ live, touch, forms, state, visits: visits.length, errors });
} catch (e) {
  console.error({ visits, errors });
  await shot('itch-failed').catch(() => {});
  throw e;
} finally {
  await browser.close();
}
