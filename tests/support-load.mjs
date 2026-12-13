// Only the local Wrangler service is allowed to receive synthetic tea.
import assert from 'node:assert/strict';
const url = 'http://127.0.0.1:8817/support';
const headers = { Origin: 'http://127.0.0.1:4417' };
const info = async () => (await fetch(url, { headers })).json();
const { day, total } = await info();
async function send(id) {
  const response = await fetch(url + '/tea', { method: 'POST', headers, body: day + '/' + id });
  assert.equal(response.status, 200);
  return response.json();
}
const token = crypto.randomUUID();
const duplicates = await Promise.all(Array.from({ length: 12 }, () => send(token)));
assert.equal(duplicates.filter((r) => r.added).length, 1);
assert.ok(duplicates.every((r) => r.total === total + 1));
const distinct = await Promise.all(Array.from({ length: 100 }, () => send(crypto.randomUUID())));
assert.equal(new Set(distinct.map((r) => r.total)).size, 100);
assert.ok(distinct.every((r) => r.added));
assert.equal((await info()).total, total + 101);
console.log('Local Worker: 12 simultaneous retries counted once. 100 distinct concurrent receipts counted exactly 100 times.');
