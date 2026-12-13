import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicLinks, supportLinks } from '../support/links.js';
import { verifyItch } from '../scripts/verify-itch.mjs';
import { supportRequest } from '../worker/src/support.mjs';

const base = 'https://gghf.itch.io/';
const [a, b, c, dedicated] = ['nomadgirls', 'cakedebate', 'airport-girl-momo', 'windknot-island']
  .map((slug) => base + slug + '/donate');
const coffee = 'https://buymeacoffee.com/sample';

test('GGHF projects are opt-in, individually labelled and deduplicated in configured order', () => {
  const list = supportLinks([b, coffee, a, c, b, coffee].join(', '));
  assert.deepEqual(list.map(({ id, name }) => [id, name]), [
    ['itch', '도쫀쿠 배틀'], ['coffee', 'Buy Me a Coffee'], ['itch', '길건너용사들'], ['itch', 'ICN Airport Girl'],
  ]);
  assert.deepEqual(list, publicLinks([b, coffee, a, c]));
  assert.deepEqual(publicLinks(null), []);
  assert.deepEqual(publicLinks([{}, null, false, 2, a + ',' + b, [c], ' ' + c]), []);
  assert.deepEqual(supportLinks(''), []);
});

test('a Windknot checkout cannot silently stand in for any other game, or vice versa', () => {
  for (const urls of [[a, dedicated, coffee, c], [dedicated, a, b, coffee], [b, dedicated, dedicated, coffee]]) {
    assert.deepEqual(publicLinks(urls).map(({ url }) => url), [dedicated, coffee]);
    assert.deepEqual(supportLinks(urls.join(','))[0], {
      id: 'itch', project: 'windknot-island', name: '바람매듭', url: dedicated,
    });
  }
});

test('profiles, other creators, non-donation pages and altered URL variants stay out', async () => {
  let requests = 0;
  for (const url of [base, base + 'donate', base + 'nomadgirls', base + 'nemo-do/purchase',
    base + 'nemo-do/donate', base + 'unknown/donate', base + 'nomadgirls/purchase', a + '?next=x',
    a + '#room', a + '/', a + '/extra', a.replace('https:', 'http:'), a.replace('gghf.', 'other.'),
    a.replace('.io/', '.io.example.org/'), a.replace('.io/', '.io@bad.example/'),
    a.replace('.io/', '.io:443/'), a.replace('nomadgirls', 'a/../nomadgirls'),
    a.replace('nomadgirls', '%6eomadgirls'), a.replace('/donate', '%2Fdonate')]) {
    assert.deepEqual(supportLinks(url), [], url);
    await assert.rejects(verifyItch(url, () => requests++), /GGHF/);
  }
  assert.equal(requests, 0);
});

test('Worker serves the configured checkout list even when the free tea counter is down', async () => {
  const env = {
    SUPPORT_URLS: [a, b, 'https://other.itch.io/game/donate', c, a].join(','),
    SUPPORT_BOOK: { idFromName: () => 'book', get: () => ({ total: async () => { throw Error(); } }) },
  };
  const req = new Request('https://example.test/support');
  const read = async () => (await supportRequest(req, env, {}, 0)).json();
  assert.deepEqual(await read(), { day: '1970-01-01', total: null, links: [a, b, c] });
  delete env.SUPPORT_URLS;
  assert.deepEqual((await read()).links, []);
});

test('operator preflight requires a matching GGHF project, author and payment form, and never submits', async () => {
  const html = `<body data-page_name="game_donate">
    <h1><a href="https://gghf.itch.io/nomadgirls">길건너용사들</a></h1>
    <div class="author"><a href="https://gghf.itch.io">GGHF</a></div>
    <form action="//gghf.itch.io/nomadgirls/purchase" method="POST">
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
  assert.equal(await check(html), '길건너용사들');
  for (const status of [301, 302, 404, 429, 500]) await assert.rejects(check(html, { status }), /HTTP/);
  await assert.rejects(check(html, { url: b }), /HTTP/);
  await assert.rejects(check(html, { headers: new Headers() }), /HTTP/);
  for (const body of [html.replace('GGHF', 'Other'), html.replace('길건너용사들', '바람매듭'),
    html.replace('nomadgirls', 'cakedebate'), html.replace('checkout_btn', 'disabled'),
    html.replace('nomadgirls/purchase', 'other/purchase'), html.replace('game_donate', 'game_page'),
    '<script>' + html + '</script>', '<!--' + html + '-->']) {
    await assert.rejects(check(body), /확인할 수 없습니다/);
  }
});
