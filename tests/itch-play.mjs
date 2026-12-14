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
const expected = account + 'meditation-online/donate';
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
      visit.url === account + 'static/manifest.json' && visit.referrer === expected)
    return r.continue();
  visits.push(visit);
  if (!req.isNavigationRequest() || visit.referrer || visit.method !== 'GET' || visit.url !== expected) {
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
game.searchParams.set('v', '1.7.2');
game.searchParams.set('room', 'test-' + crypto.randomUUID().slice(0, 10));
if (!live) game.searchParams.set('ws', 'ws://127.0.0.1:8820/ws');
try {
  await mkdir(output, { recursive: true });
  await p.goto(game.href);
  await p.waitForFunction(() => window.islandSnapshot?.().transport === 'worker');
  await tap('#journal-open');
  assert.equal(apiReads, 0);
  const checkDirect = async (page, selector) => {
    const link = page.locator(selector);
    assert.deepEqual(await link.evaluate(a => [a.tagName, a.href, a.rel, a.target, a.referrerPolicy]),
      ['A', expected, 'noopener noreferrer', '_blank', 'no-referrer']);
    assert.ok((await link.innerText()).includes('Meditation Online'));
    assert.equal(await page.locator('#tea-projects').count(), 0);
    const before = visits.length;
    const [popup] = await Promise.all([ctx.waitForEvent('page'), touch ? link.tap() : link.click()]);
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(popup.url(), expected);
    assert.ok(await popup.evaluate(() => !opener && !document.referrer));
    if (forms) {
      assert.equal((await popup.innerText('h1')).trim(), 'Meditation Online');
      assert.equal(await popup.innerText('.author a'), 'GGHF');
      assert.ok(await popup.locator('button.checkout_btn').first().isVisible());
      assert.equal(await popup.inputValue('input.email_input'), '');
    }
    await popup.close();
    await page.bringToFront();
    assert.equal(visits.length, before + 1);
    checks.push({ selector, url: expected, noOpener: true, noReferrer: true, publicForm: forms });
  };
  await shot('itch-journal');
  await checkDirect(p, '#journal-support');
  assert.equal(apiReads, 0);
  assert.equal(await p.isVisible('#sheet[open]'), true);
  assert.equal(await p.isVisible('#support'), false);
  await tap('#journal-free');
  await p.waitForSelector('#tea-send:enabled');
  assert.equal(await p.isVisible('.tea-clock'), true);
  await shot('itch-home');
  await checkDirect(p, '#support .tea-itch');
  await tap('.tea-close');
  const state = await p.evaluate(() => {
    const { hp, merit, gameOver, transport } = window.islandSnapshot();
    return { hp, merit, gameOver, transport };
  });
  assert.deepEqual(state, { hp: 60, merit: 0, gameOver: false, transport: 'worker' });
  const page = await ctx.newPage();
  let sockets = 0;
  page.on('websocket', () => sockets++);
  await page.goto(host + 'support/?room=private&url=https%3A%2F%2Finvalid.example');
  await checkDirect(page, '.tea-itch');
  await page.screenshot({ path: join(output, 'itch-standalone.png') });
  assert.equal(sockets, 0);
  const solo = await ctx.newPage();
  await solo.goto(host + '?mode=solo');
  await solo.waitForSelector('#boot', { state: 'hidden' });
  await solo.click('#journal-open');
  await checkDirect(solo, '#journal-support');
  if (touch) {
    await p.bringToFront();
    await p.setViewportSize({ width: 668, height: 375 });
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
