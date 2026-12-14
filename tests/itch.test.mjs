import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicLinks, supportLinks } from '../support/links.js';
import { verifyItch } from '../scripts/verify-itch.mjs';
import { supportRequest } from '../worker/src/support.mjs';

const base = 'https://gghf.itch.io/';
const a = base + 'meditation-online/donate';
const old = ['nomadgirls', 'cakedebate', 'airport-girl-momo', 'windknot-island'].map(slug => base + slug + '/donate');
const coffee = 'https://buymeacoffee.com/sample';

test('only the Meditation Online checkout is eligible for GGHF support', () => {
  const list = supportLinks([...old, a, coffee, a, coffee].join(', '));
  assert.deepEqual(list, [
    { id: 'itch', project: 'meditation-online', name: 'Meditation Online', url: a },
    { id: 'coffee', name: 'Buy Me a Coffee', url: coffee },
  ]);
  assert.deepEqual(publicLinks([a, ...old, coffee]), list);
  assert.deepEqual(publicLinks(old), []);
  assert.deepEqual(publicLinks(null), []);
  assert.deepEqual(publicLinks([{}, null, false, 2, a + ',' + a, [a], ' ' + a]), []);
  assert.deepEqual(supportLinks(''), []);
});

test('journal, retry screen and standalone links go straight to the same new tab without an API call', async () => {
  const { bindCheckout, attachSupport } = await import('../support/tea.js');
  const makeLink = () => {
    const text = { strong: {}, small: {} };
    return {
      dataset: {}, querySelector: key => text[key], setAttribute(key, value) { this[key] = value; },
    };
  };
  const panel = attachSupport({ addEventListener() {} }, { solo: true, hp: {} });
  const journal = makeLink(), over = makeLink(), standalone = makeLink();
  for (const el of [journal, over]) {
    const free = {};
    panel.bindEntry(el, free);
    assert.equal(typeof free.onclick, 'function');
    assert.equal(el.querySelector('strong').textContent, '개발자에게 차 한 잔');
    assert.match(el.querySelector('small').textContent, /Meditation Online.*itch.io/);
  }
  bindCheckout(standalone);
  for (const link of [journal, over, standalone]) {
    assert.equal(link.href, a);
    assert.equal(link.onclick, undefined);
    assert.equal(link.target, '_blank');
    assert.equal(link.rel, 'noopener noreferrer');
    assert.equal(link.referrerPolicy, 'no-referrer');
    assert.equal(link.dataset.project, 'meditation-online');
    assert.match(link['aria-label'], /Meditation Online.*새 탭/);
  }
});

test('profiles, other creators, non-donation pages and altered URL variants stay out', async () => {
  let requests = 0;
  for (const url of [...old, base, base + 'donate', base + 'meditation-online', base + 'nemo-do/purchase',
    base + 'nemo-do/donate', base + 'unknown/donate', base + 'meditation-online/purchase', a + '?next=x',
    a + '#room', a + '/', a + '/extra', a.replace('https:', 'http:'), a.replace('gghf.', 'other.'),
    a.replace('.io/', '.io.example.org/'), a.replace('.io/', '.io@bad.example/'),
    a.replace('.io/', '.io:443/'), a.replace('meditation-online', 'a/../meditation-online'),
    a.replace('meditation-online', '%6deditation-online'), a.replace('/donate', '%2Fdonate')]) {
    assert.deepEqual(supportLinks(url), [], url);
    await assert.rejects(verifyItch(url, () => requests++), /GGHF/);
  }
  assert.equal(requests, 0);
});

test('Worker serves the configured checkout list even when the free tea counter is down', async () => {
  const env = {
    SUPPORT_URLS: [...old, a, 'https://other.itch.io/game/donate', a].join(','),
    SUPPORT_BOOK: { idFromName: () => 'book', get: () => ({ total: async () => { throw Error(); } }) },
  };
  const req = new Request('https://example.test/support');
  const read = async () => (await supportRequest(req, env, {}, 0)).json();
  assert.deepEqual(await read(), { day: '1970-01-01', total: null, links: [a] });
  delete env.SUPPORT_URLS;
  assert.deepEqual((await read()).links, []);
});

test('operator preflight requires a matching GGHF project, author and payment form, and never submits', async () => {
  const html = `<body data-page_name="game_donate">
    <h1><a href="https://gghf.itch.io/meditation-online">Meditation Online</a></h1>
    <div class="author"><a href="https://gghf.itch.io">GGHF</a></div>
    <form action="//gghf.itch.io/meditation-online/purchase" method="POST">
      <button class="checkout_btn checkout_paypal">PayPal</button></form></body>`;
  const check = (body, changes = {}) => verifyItch(a, async (url, options) => {
    assert.equal(url, a);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    return {
      url, status: 200, headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => body, ...changes,
    };
  });
  assert.equal(await check(html), 'Meditation Online');
  for (const status of [301, 302, 404, 429, 500]) await assert.rejects(check(html, { status }), /HTTP/);
  await assert.rejects(check(html, { url: old[0] }), /HTTP/);
  await assert.rejects(check(html, { headers: new Headers() }), /HTTP/);
  for (const body of [html.replace('GGHF', 'Other'), html.replace('Meditation Online', 'Meditation Online 2'), html.replace('h1>', 'h2>'),
    html.replace('meditation-online', 'cakedebate'), html.replace('checkout_btn', 'disabled'),
    html.replace('meditation-online/purchase', 'other/purchase'), html.replace('game_donate', 'game_page'),
    '<script>' + html + '</script>', '<!--' + html + '-->']) {
    await assert.rejects(check(body), /확인할 수 없습니다/);
  }
});
