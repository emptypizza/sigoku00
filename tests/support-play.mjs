// Real UI inputs. Public runs never write to the tea book or visit a payee.
// Local runs route only the official support API to the loopback Worker.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const live = process.argv[2] === 'live', touch = process.argv[3] === 'touch';
const output = process.argv[4] || '/tmp/sigoku00-support-play';
const host = live ? 'https://emptypizza.github.io/sigoku00/' : 'http://127.0.0.1:4417/';
const api = 'https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support';
const browser = touch ? await webkit.launch({ executablePath: process.env.WEBKIT_BINARY }) :
  await chromium.launch({ channel: 'chrome' });
const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const context = await browser.newContext({
  locale: 'ko-KR', viewport, screen: viewport, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch,
});
const errors = [], checks = [], requests = [];
let port = 8817;
let release;
const bothSending = new Promise((resolve) => { release = resolve; });
const record = (label, info = {}) => {
  checks.push({ label, ...info });
  console.log(label, info);
};
const shot = async (p, label) => {
  await p.waitForTimeout(470);
  await p.screenshot({ path: join(output, label + '.png') });
};
const tap = (p, selector) => touch ? p.tap(selector) : p.click(selector);
const ready = (p) => p.waitForFunction(() => window.islandSnapshot?.().transport === 'worker' &&
  !document.querySelector('#island').inert, null, { timeout: 20000 });
const team = 'tea-' + crypto.randomUUID().slice(0, 12);
function gameUrl(port = 8817) {
  const url = new URL(host);
  url.searchParams.set('v', '1.7.2');
  url.searchParams.set('room', team);
  if (!live) url.searchParams.set('ws', 'ws://127.0.0.1:' + port + '/ws');
  return url.href;
}
const card = async (p) => {
  await tap(p, '#journal-free');
  await p.waitForSelector('#support[open] #tea-send:enabled, #support.tea-sent');
  assert.equal(await p.isVisible('.tea-clock'), true);
  assert.equal(await p.isVisible('#sheet[open]'), true);
};
const journal = (p) => touch ? tap(p, '#journal-open') : p.keyboard.press('m');
const close = (p) => touch ? tap(p, '.tea-close') : p.keyboard.press('Escape');
const back = (p) => touch ? tap(p, '#sheet .close') : p.keyboard.press('Escape');
const read = async (p) => {
  const { hp, merit, gameOver, timeLeft, transport } = await readWorld(p);
  return { hp, merit, gameOver, timeLeft, transport };
};

context.setDefaultTimeout(12000);
context.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)));
await context.route(api + '**', async (route) => {
  const r = route.request();
  const headers = r.headers();
  requests.push({ method: r.method(), path: new URL(r.url()).pathname,
    privateData: Boolean(headers.referer || headers.cookie || headers.authorization || new URL(r.url()).search) });
  if (live) {
    if (r.method() !== 'GET') {
      errors.push('unexpected live write');
      return route.abort();
    }
    return route.continue();
  }
  // Hold the two local requests until both clicks have been dispatched.
  // A faster tab would otherwise disable the other tab via the storage event.
  if (r.method() === 'POST' && port === 8817) {
    if (requests.filter((entry) => entry.method === 'POST').length === 2) release();
    await bothSending;
  }
  const response = await route.fetch({ url: 'http://127.0.0.1:' + port + new URL(r.url()).pathname,
    headers: { ...headers, Origin: new URL(host).origin } });
  await route.fulfill({ response });
});
const p = await context.newPage();
try {
  await mkdir(output, { recursive: true });
  await p.goto(gameUrl(), { waitUntil: 'domcontentloaded' });
  await ready(p);
  const before = await read(p);
  await journal(p);
  await shot(p, 'journal');
  assert.equal(requests.length, 0);
  await card(p);
  assert.match(await p.innerText('#tea-send'), /무료/);
  assert.ok((await p.innerText('.tea-clock b')).match(/^[0-9]+:\d\d$/));
  await shot(p, 'tea');
  const after = await read(p);
  assert.equal(after.hp, before.hp);
  assert.equal(after.merit, before.merit);
  record('journal, timer and unchanged character', after);
  await tap(p, '.tea-log summary');
  await p.locator('.tea-log article h3').last().scrollIntoViewIfNeeded();
  await shot(p, 'story');
  await close(p);
  assert.equal(await p.isVisible('#sheet[open]'), true);
  assert.equal(await p.isVisible('#support'), false);
  if (!touch) assert.equal(await p.evaluate(() => document.activeElement.id), 'journal-free');
  await back(p);
  await p.locator('#sheet').waitFor({ state: 'hidden' });
  if (!touch) {
    await walkToZ(p, 43.2);
    assert.equal((await readWorld(p)).player.area, 'hall');
    await journal(p);
    await p.locator('#sheet[open]').waitFor();
    assert.match(await p.innerText('#sheet h2'), /운림당/);
    await card(p);
    await shot(p, 'hall');
    await close(p);
    await back(p);
    record('walk to hall and return from support to practice journal');
  }

  const page = await context.newPage();
  let sockets = 0;
  page.on('websocket', () => sockets++);
  await page.goto(host + 'support/');
  await page.locator('#tea-send:enabled').waitFor();
  assert.match(await page.innerText('#tea-send'), /무료/);
  await shot(page, 'standalone');
  assert.equal(sockets, 0);
  record('standalone page does not join a world', { sockets });
  if (!live) {
    assert.equal(await page.locator('.tea-links a').count(), 0);
    await journal(p);
    await card(p);
    const info = async () => (await fetch('http://127.0.0.1:8817/support')).json();
    const initial = (await info()).total;
    await p.waitForTimeout(420);
    await Promise.all([tap(p, '#tea-send'), tap(page, '#tea-send')]);
    for (const tab of [page, p]) await tab.locator('.tea-sent').waitFor();
    assert.equal((await info()).total, initial + 1);
    await shot(p, 'sent');
    assert.equal((await readWorld(p)).merit, before.merit);
    assert.equal((await readWorld(p)).hp, before.hp);
    await page.reload();
    await page.locator('.tea-sent').waitFor();
    assert.equal(await page.isDisabled('#tea-send'), true);
    record('two tabs, one count, reload remembers receipt, no HP or merit reward');
    port = 8819;
    const payment = 'https://www.postype.com/@local-sample/post/1234567';
    let referrer;
    await context.route(payment, (r) => {
      referrer = r.request().headers().referer || '';
      return r.fulfill({ contentType: 'text/html', body: '<p>Local checkout test</p>' });
    });
    await close(p);
    await card(p);
    await p.locator('.tea-links a').first().waitFor();
    assert.deepEqual(await p.locator('.tea-links a').evaluateAll((as) =>
      as.map((a) => [a.href, a.rel, a.target, a.referrerPolicy])), [
      [payment, 'noopener noreferrer', '_blank', 'no-referrer'],
      ['https://buymeacoffee.com/local-sample', 'noopener noreferrer', '_blank', 'no-referrer'],
    ]);
    await shot(p, 'configured');
    const [popup] = await Promise.all([context.waitForEvent('page'), tap(p, '.tea-links a:first-child')]);
    await popup.waitForLoadState();
    assert.equal(referrer, '');
    assert.ok(await popup.evaluate(() => !opener && !document.referrer));
    await popup.close();
    record('configured provider link, intercepted locally, no opener or referrer');
    await close(p);
    await back(p);
    await page.close();
    await p.goto(gameUrl(8818), { waitUntil: 'domcontentloaded' });
    await ready(p);
    await journal(p);
    await card(p);
    assert.equal(await p.getAttribute('.tea-itch', 'href'), 'https://gghf.itch.io/meditation-online/donate');
    await p.waitForFunction(() => window.islandSnapshot().gameOver, null, { timeout: 25000 });
    await shot(p, 'over');
    assert.equal(await p.isVisible('#support'), false);
    assert.equal(await p.isVisible('#sheet'), false);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'hp-retry');
    assert.equal(await p.getAttribute('#over-support', 'href'), 'https://gghf.itch.io/meditation-online/donate');
    await tap(p, '#over-free');
    await p.locator('#support[open] .tea-links a').first().waitFor();
    assert.equal(await p.isVisible('.tea-clock'), false);
    await shot(p, 'after-over');
    await close(p);
    assert.equal((await readWorld(p)).gameOver, true);
    await tap(p, '#hp-retry');
    await p.waitForFunction(() => !window.islandSnapshot().gameOver);
    const reset = await read(p);
    assert.equal(reset.hp, 60);
    assert.equal(reset.merit, -10);
    record('server expiration while reading, game over support and retry', reset);
  }
  assert.ok(requests.every((r) => !r.privateData));
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'checks.json'), JSON.stringify({ checks, requests, errors }, null, 2));
} catch (e) {
  console.error({ errors, requests });
  await shot(p, 'failure').catch(() => {});
  throw e;
} finally {
  await browser.close();
}
