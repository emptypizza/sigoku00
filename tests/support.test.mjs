import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teaDay, nextMidnight, supportRequest } from '../worker/src/support.mjs';
import { supportLinks } from '../support/links.js';

const origin = 'https://emptypizza.github.io';
const headers = { 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store' };
const now = Date.parse('2026-12-13T03:00:00Z');
const post = 'https://www.postype.com/@local-sample/post/1234567';
const coffee = 'https://buymeacoffee.com/local-sample';

function env(links = '') {
  const calls = [];
  const book = {
    async total() { return calls.length; },
    async sendTea(day, digest) {
      calls.push([day, digest]);
      return { total: calls.length, added: true };
    },
  };
  return {
    calls, book, SUPPORT_URLS: links,
    TEA_RATE: { limit: async () => ({ success: true }) },
    SUPPORT_BOOK: { idFromName: (name) => name, get: () => book },
  };
}

function make(path = '/support', method = 'GET', body) {
  const h = { Origin: origin };
  if (body !== undefined) {
    h['Content-Type'] = 'text/plain;charset=UTF-8';
    h['Content-Length'] = String(Buffer.byteLength(body));
  }
  return new Request('https://example.test' + path, { headers: h, method, body });
}

test('support only exposes named HTTPS creator pages, one per service', () => {
  assert.deepEqual(supportLinks(undefined), []);
  assert.deepEqual(supportLinks([post, coffee]), []);
  assert.deepEqual(supportLinks([post, coffee, post, 'https://ko-fi.com/test',
    'https://github.com/sponsors/test', 'https://toon.at/donate/sample'].join(', ')).map((x) => x.id),
    ['postype', 'coffee', 'ko-fi', 'github', 'toonation']);
  for (const link of ['https://local-sample.postype.com/post/1', post.replace('@', '%40')])
    assert.equal(supportLinks(link)[0].id, 'postype');
  for (const s of ['not a url', 'http://ko-fi.com/test', 'https://www.postype.com/',
      'https://buymeacoffee.com.example.test/x', 'https://buymeacoffee.com@other.test/x',
      'https://buymeacoffee.com/../', coffee + '#key', post + '?room=test', post + '/extra',
      'https://github.com/anything', 'https://ko-fi.com/%2f', 'https://buymeacoffee.com/.'])
    assert.deepEqual(supportLinks(s), [], s);
});

test('a day always changes at midnight in Korea, including New Year', () => {
  const midnight = Date.parse('2027-01-01T00:00:00+09:00');
  assert.equal(teaDay(midnight - 1), '2026-12-31');
  assert.equal(teaDay(midnight), '2027-01-01');
  assert.equal(nextMidnight(midnight - 1), midnight);
  assert.equal(nextMidnight(midnight), midnight + 86_400_000);
});

test('GET exposes only the total, Korea date and configured pages. No default payee', async () => {
  const s = env();
  const res = await supportRequest(make(), s, headers, now);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { day: '2026-12-13', total: 0, links: [] });
  s.SUPPORT_URLS = [coffee, 'https://other.test/a', post].join(',');
  const info = await (await supportRequest(make(), s, headers, now)).json();
  assert.deepEqual(info.links, [coffee, post]);
  assert.equal(s.calls.length, 0);
  s.book.total = async () => { throw new Error('no data'); };
  const outage = await (await supportRequest(make(), s, headers, now)).json();
  assert.deepEqual(outage, { day: '2026-12-13', total: null, links: [coffee, post] });
});

test('origin, method, stale day, malformed or extraneous fields cannot write', async () => {
  const s = env();
  const body = '2026-12-13/' + crypto.randomUUID();
  const write = (b = body) => make('/support/tea', 'POST', b);
  assert.equal((await supportRequest(make(), s, {}, now)).status, 403);
  assert.equal((await supportRequest(write(), s, {}, now)).status, 403);
  const noOrigin = write();
  noOrigin.headers.delete('Origin');
  assert.equal((await supportRequest(noOrigin, s, {}, now)).status, 403);
  assert.equal((await supportRequest(make('/support', 'POST'), s, headers, now)).status, 405);
  assert.equal((await supportRequest(make('/support/tea'), s, headers, now)).status, 405);
  assert.equal((await supportRequest(make('/support?url=test'), s, headers, now)).status, 400);
  assert.equal((await supportRequest(make('/support/tea', 'OPTIONS'), s, headers, now)).status, 204);
  const invalid = write();
  invalid.headers.set('Content-Type', 'application/json');
  for (const req of [invalid, write(body + 'a'), write('{}'), write('2026-12-13/' + 'a'.repeat(36)),
    write(JSON.stringify({ merit: 1000, hp: 120, donated: true }))])
    assert.equal((await supportRequest(req, s, headers, now)).status, 400);
  assert.equal((await supportRequest(write(), s, headers, nextMidnight(now))).status, 409);
  s.TEA_RATE.limit = async () => ({ success: false });
  assert.equal((await supportRequest(write(), s, headers, now)).status, 429);
  assert.equal(s.calls.length, 0);
});

test('only a daily digest is sent to storage, never the raw receipt or game credentials', async () => {
  const s = env();
  const id = crypto.randomUUID();
  for (const t of [now, now, nextMidnight(now)]) {
    const body = teaDay(t) + '/' + id;
    const res = await supportRequest(make('/support/tea', 'POST', body), s, headers, t);
    assert.deepEqual(await res.json(), { day: teaDay(t), added: true, total: s.calls.length });
  }
  const [a, b, c] = s.calls;
  assert.equal(a.length, 2);
  assert.equal(a[1].byteLength, 32);
  assert.deepEqual(a, b);
  assert.notDeepEqual(c[1], b[1]);
  s.book.sendTea = async () => { throw new Error('offline'); };
  assert.equal((await supportRequest(make('/support/tea', 'POST', teaDay(now) + '/' + id),
    s, headers, now)).status, 503);
});

test('browsers may omit Content-Length but cannot exceed the 47-byte receipt limit', async () => {
  const s = env();
  const body = teaDay(now) + '/' + crypto.randomUUID();
  for (const [data, code] of [[body + '1', 400], [body.slice(1), 400], [body, 200]]) {
    const request = make('/support/tea', 'POST', data);
    request.headers.delete('Content-Length');
    assert.equal((await supportRequest(request, s, headers, now)).status, code);
  }
  assert.equal(s.calls.length, 1);
});
